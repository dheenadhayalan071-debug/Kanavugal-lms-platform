-- Keep catalog metadata scoped to the same relationships used for modules and lessons.
create or replace function public.can_access_batch(target_batch_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.is_lms_admin()), false)
    or exists (select 1 from public.batches b where b.id = target_batch_id
      and b.lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.batch_enrollments be where be.batch_id = target_batch_id
      and be.student_id = (select auth.uid()) and be.is_active and (select public.current_lms_role()) = 'STUDENT')
    or exists (select 1 from public.parent_student_links l join public.batch_enrollments be on be.student_id = l.student_id
      where l.parent_id = (select auth.uid()) and l.is_active and be.batch_id = target_batch_id and be.is_active
        and (select public.current_lms_role()) = 'PARENT');
$$;
create or replace function public.can_access_course(target_course_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.is_lms_admin()), false)
    or exists (select 1 from public.courses c where c.id = target_course_id
      and c.instructor_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.batch_courses bc join public.batches b on b.id = bc.batch_id
      where bc.course_id = target_course_id and b.lead_teacher_id = (select auth.uid())
        and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.course_enrollments ce where ce.course_id = target_course_id
      and ce.student_id = (select auth.uid()) and (select public.current_lms_role()) = 'STUDENT')
    or exists (select 1 from public.batch_courses bc join public.batch_enrollments be on be.batch_id = bc.batch_id
      where bc.course_id = target_course_id and be.student_id = (select auth.uid()) and be.is_active
        and (select public.current_lms_role()) = 'STUDENT')
    or exists (select 1 from public.parent_student_links l join public.course_enrollments ce on ce.student_id = l.student_id
      where l.parent_id = (select auth.uid()) and l.is_active and ce.course_id = target_course_id
        and (select public.current_lms_role()) = 'PARENT')
    or exists (select 1 from public.parent_student_links l join public.batch_enrollments be on be.student_id = l.student_id
      join public.batch_courses bc on bc.batch_id = be.batch_id
      where l.parent_id = (select auth.uid()) and l.is_active and be.is_active and bc.course_id = target_course_id
        and (select public.current_lms_role()) = 'PARENT');
$$;
revoke all on function public.can_access_batch(uuid) from public, anon;
revoke all on function public.can_access_course(uuid) from public, anon;
grant execute on function public.can_access_batch(uuid), public.can_access_course(uuid) to authenticated;

drop policy "batches_read_approved" on public.batches;
create policy "batches_read_related" on public.batches for select to authenticated
  using (is_active and (select public.can_access_batch(id)) or (select public.is_lms_admin()));
drop policy "batch_courses_read_approved" on public.batch_courses;
create policy "batch_courses_read_related" on public.batch_courses for select to authenticated
  using ((select public.can_access_batch(batch_id)) or (select public.can_access_course(course_id)));
drop policy "courses_read_published_or_staff" on public.courses;
create policy "courses_read_enrolled_or_assigned" on public.courses for select to authenticated
  using ((select public.can_access_course(id)) or (is_published and exists (
    select 1 from public.course_enrollments ce where ce.course_id = courses.id and ce.student_id = (select auth.uid())
  )));

-- Branch contacts and addresses are visible only to admins and members of that branch.
drop policy "branches_read_active" on public.branches;
create policy "branches_read_related" on public.branches for select to authenticated
  using (is_active and ((select public.is_lms_admin()) or exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.branch_id = branches.id
  )));
