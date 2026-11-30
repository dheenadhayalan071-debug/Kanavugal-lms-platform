-- Local tuition accounts use generated usernames instead of needing a deliverable email.
alter table public.profiles add column if not exists username text;
create unique index if not exists profiles_username_ci_unique
  on public.profiles (lower(username)) where username is not null;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^(STU|TCH|PAR)-[A-HJ-NP-Z2-9]{6}$');

-- The roster still returns a text login identifier in its existing second column;
-- prefer the generated username and retain the email fallback for older accounts.
create or replace function public.list_batch_students(target_batch_id uuid)
returns table(student_id uuid, email text, full_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce((select public.is_lms_admin()), false) and not exists (
    select 1 from public.batches b where b.id = target_batch_id and b.lead_teacher_id = (select auth.uid())
      and (select public.current_lms_role()) = 'TEACHER'
  ) then
    raise exception 'You are not assigned to this batch' using errcode = '42501';
  end if;
  return query
  select p.id, coalesce(p.username, p.email), p.full_name
  from public.batch_enrollments be join public.profiles p on p.id = be.student_id
  where be.batch_id = target_batch_id and be.is_active
  order by p.full_name, coalesce(p.username, p.email);
end;
$$;
revoke all on function public.list_batch_students(uuid) from public, anon;
grant execute on function public.list_batch_students(uuid) to authenticated;
