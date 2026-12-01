-- Private, module-scoped course attachments. No public bucket or public object URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lms-course-materials',
  'lms-course-materials',
  false,
  52428800,
  array['application/pdf', 'video/mp4', 'video/webm', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table public.course_materials (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  file_name text not null check (length(trim(file_name)) between 1 and 255),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'video/mp4', 'video/webm', 'image/jpeg', 'image/png')),
  file_size bigint not null check (file_size between 1 and 52428800),
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index course_materials_module_idx on public.course_materials(module_id, created_at desc);
alter table public.course_materials enable row level security;
revoke all on public.course_materials from public, anon;
grant select, insert, delete on public.course_materials to authenticated;

create or replace function public.can_manage_module_material(target_module_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.is_lms_admin()), false)
    or ((select public.current_lms_role()) = 'TEACHER' and exists (
      select 1 from public.modules m join public.courses c on c.id = m.course_id
      where m.id = target_module_id and c.instructor_id = (select auth.uid())
    ));
$$;

create or replace function public.can_read_module_material(target_module_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.can_manage_module_material(target_module_id)), false)
    or exists (
      select 1 from public.modules m join public.courses c on c.id = m.course_id
      where m.id = target_module_id and m.is_published and c.is_published
        and (select public.can_access_course(c.id))
    );
$$;

-- Object names are course UUID / module UUID / random-prefixed filename.
-- Validate before casting so malformed object names safely fail closed.
create or replace function public.course_material_object_allowed(course_folder text, module_folder text, require_manage boolean default false)
returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  parsed_course_id uuid;
  parsed_module_id uuid;
begin
  if course_folder is null or module_folder is null
    or course_folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or module_folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  parsed_course_id := course_folder::uuid;
  parsed_module_id := module_folder::uuid;
  if not exists (select 1 from public.modules m where m.id = parsed_module_id and m.course_id = parsed_course_id) then
    return false;
  end if;
  if require_manage then
    return public.can_manage_module_material(parsed_module_id);
  end if;
  return public.can_read_module_material(parsed_module_id);
end;
$$;

revoke all on function public.can_manage_module_material(uuid) from public, anon;
revoke all on function public.can_read_module_material(uuid) from public, anon;
revoke all on function public.course_material_object_allowed(text, text, boolean) from public, anon;
grant execute on function public.can_manage_module_material(uuid) to authenticated;
grant execute on function public.can_read_module_material(uuid) to authenticated;
grant execute on function public.course_material_object_allowed(text, text, boolean) to authenticated;

create policy "course_materials_read_related" on public.course_materials for select to authenticated
  using (public.can_read_module_material(module_id));
create policy "course_materials_upload_by_course_staff" on public.course_materials for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and public.can_manage_module_material(module_id));
create policy "course_materials_delete_by_course_staff" on public.course_materials for delete to authenticated
  using (public.can_manage_module_material(module_id));

create policy "lms_course_materials_read_authorized" on storage.objects for select to authenticated
  using (bucket_id = 'lms-course-materials'
    and public.course_material_object_allowed((storage.foldername(name))[1], (storage.foldername(name))[2], false));
create policy "lms_course_materials_upload_course_staff" on storage.objects for insert to authenticated
  with check (bucket_id = 'lms-course-materials'
    and public.course_material_object_allowed((storage.foldername(name))[1], (storage.foldername(name))[2], true));
create policy "lms_course_materials_update_course_staff" on storage.objects for update to authenticated
  using (bucket_id = 'lms-course-materials'
    and public.course_material_object_allowed((storage.foldername(name))[1], (storage.foldername(name))[2], true))
  with check (bucket_id = 'lms-course-materials'
    and public.course_material_object_allowed((storage.foldername(name))[1], (storage.foldername(name))[2], true));
create policy "lms_course_materials_delete_course_staff" on storage.objects for delete to authenticated
  using (bucket_id = 'lms-course-materials'
    and public.course_material_object_allowed((storage.foldername(name))[1], (storage.foldername(name))[2], true));
