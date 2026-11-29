-- The related-course helper already covers admin, teacher, student, and guardian
-- access. The extra enrollment subquery here invokes course_enrollments' policy,
-- which checks courses again and creates a recursive RLS policy chain.
drop policy if exists "courses_read_enrolled_or_assigned" on public.courses;
create policy "courses_read_enrolled_or_assigned" on public.courses for select to authenticated
  using ((select public.can_access_course(id)));
