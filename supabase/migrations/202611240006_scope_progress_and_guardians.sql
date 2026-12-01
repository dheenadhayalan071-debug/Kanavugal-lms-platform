-- A learner may create progress only for course content they are actually enrolled in.
drop policy "progress_student_write_own" on public.module_progress;
drop policy "progress_student_update_own" on public.module_progress;
create policy "progress_student_write_enrolled" on public.module_progress for insert to authenticated
  with check (student_id = (select auth.uid()) and (select public.current_lms_role()) = 'STUDENT'
    and exists (select 1 from public.modules m where m.id = module_progress.module_id and (
      exists (select 1 from public.course_enrollments ce where ce.course_id = m.course_id and ce.student_id = (select auth.uid()))
      or exists (select 1 from public.batch_courses bc join public.batch_enrollments be on be.batch_id = bc.batch_id
        where bc.course_id = m.course_id and be.student_id = (select auth.uid()) and be.is_active)
    )));
create policy "progress_student_update_enrolled" on public.module_progress for update to authenticated
  using (student_id = (select auth.uid()) and (select public.current_lms_role()) = 'STUDENT'
    and exists (select 1 from public.modules m where m.id = module_progress.module_id and (
      exists (select 1 from public.course_enrollments ce where ce.course_id = m.course_id and ce.student_id = (select auth.uid()))
      or exists (select 1 from public.batch_courses bc join public.batch_enrollments be on be.batch_id = bc.batch_id
        where bc.course_id = m.course_id and be.student_id = (select auth.uid()) and be.is_active)
    )))
  with check (student_id = (select auth.uid()) and (select public.current_lms_role()) = 'STUDENT'
    and exists (select 1 from public.modules m where m.id = module_progress.module_id and (
      exists (select 1 from public.course_enrollments ce where ce.course_id = m.course_id and ce.student_id = (select auth.uid()))
      or exists (select 1 from public.batch_courses bc join public.batch_enrollments be on be.batch_id = bc.batch_id
        where bc.course_id = m.course_id and be.student_id = (select auth.uid()) and be.is_active)
    )));

-- Return only minimal, already-linked child details to a guardian. No arbitrary
-- user lookup is exposed by this function.
create or replace function public.list_guardian_children()
returns table(student_id uuid, full_name text, class_level text, academic_track text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select public.current_lms_role()) is distinct from 'PARENT' then
    raise exception 'Approved guardian account required' using errcode = '42501';
  end if;
  return query select p.id, p.full_name, p.class_level, p.academic_track
  from public.parent_student_links l join public.profiles p on p.id = l.student_id
  where l.parent_id = (select auth.uid()) and l.is_active
  order by p.full_name;
end;
$$;
revoke all on function public.list_guardian_children() from public, anon;
grant execute on function public.list_guardian_children() to authenticated;
