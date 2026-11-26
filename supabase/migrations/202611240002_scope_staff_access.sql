-- Tighten role scope: teacher visibility and writes are limited to owned courses
-- and lead-teacher batches; published course modules require enrollment.

drop policy "batch_enrollments_read_self_or_staff" on public.batch_enrollments;
create policy "batch_enrollments_read_self_or_assigned" on public.batch_enrollments for select to authenticated
  using (
    student_id = (select auth.uid())
    or (select public.is_lms_admin())
    or exists (select 1 from public.batches b where b.id = batch_enrollments.batch_id
      and b.lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.parent_student_links l where l.parent_id = (select auth.uid())
      and l.student_id = batch_enrollments.student_id and l.is_active)
  );

drop policy "batches_staff_manage" on public.batches;
create policy "batches_assigned_staff_manage" on public.batches for all to authenticated
  using ((select public.is_lms_admin()) or (lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'))
  with check ((select public.is_lms_admin()) or (lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));

drop policy "batch_courses_staff_manage" on public.batch_courses;
create policy "batch_courses_assigned_staff_manage" on public.batch_courses for all to authenticated
  using ((select public.is_lms_admin()) or ((select public.current_lms_role()) = 'TEACHER' and (
    exists (select 1 from public.batches b where b.id = batch_courses.batch_id and b.lead_teacher_id = (select auth.uid()))
    or exists (select 1 from public.courses c where c.id = batch_courses.course_id and c.instructor_id = (select auth.uid()))
  )))
  with check ((select public.is_lms_admin()) or ((select public.current_lms_role()) = 'TEACHER' and (
    exists (select 1 from public.batches b where b.id = batch_courses.batch_id and b.lead_teacher_id = (select auth.uid()))
    or exists (select 1 from public.courses c where c.id = batch_courses.course_id and c.instructor_id = (select auth.uid()))
  )));

drop policy "modules_read_published_or_staff" on public.modules;
create policy "modules_read_enrolled_or_owned" on public.modules for select to authenticated
  using ((select public.is_lms_admin())
    or exists (select 1 from public.courses c where c.id = modules.course_id and c.instructor_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or (modules.is_published and exists (select 1 from public.courses c where c.id = modules.course_id and c.is_published) and (
      exists (select 1 from public.course_enrollments ce where ce.course_id = modules.course_id and ce.student_id = (select auth.uid()))
      or exists (select 1 from public.batch_courses bc join public.batch_enrollments be on be.batch_id = bc.batch_id
        where bc.course_id = modules.course_id and be.student_id = (select auth.uid()) and be.is_active)
      or exists (select 1 from public.parent_student_links l join public.batch_enrollments be on be.student_id = l.student_id
        join public.batch_courses bc on bc.batch_id = be.batch_id
        where l.parent_id = (select auth.uid()) and l.is_active and be.is_active and bc.course_id = modules.course_id)
    )));

drop policy "questions_staff_read" on public.questions;
create policy "questions_staff_read_owned_or_shared" on public.questions for select to authenticated
  using ((select public.is_lms_admin()) or created_by = (select auth.uid()) or (is_shared and (select public.current_lms_role()) = 'TEACHER'));

drop policy "exams_read_assigned_or_staff" on public.exams;
create policy "exams_read_assigned_or_owned" on public.exams for select to authenticated
  using ((select public.is_lms_admin()) or created_by = (select auth.uid())
    or exists (select 1 from public.exam_assignments ea join public.batch_enrollments be on be.batch_id = ea.batch_id
      where ea.exam_id = exams.id and exams.is_published and be.student_id = (select auth.uid()) and be.is_active)
    or exists (select 1 from public.exam_assignments ea join public.batches b on b.id = ea.batch_id
      where ea.exam_id = exams.id and b.lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));

drop policy "exam_assignments_read_assigned" on public.exam_assignments;
create policy "exam_assignments_read_related" on public.exam_assignments for select to authenticated
  using ((select public.is_lms_admin())
    or exists (select 1 from public.exams e where e.id = exam_assignments.exam_id and e.created_by = (select auth.uid()))
    or exists (select 1 from public.batches b where b.id = exam_assignments.batch_id and b.lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.exams e join public.batch_enrollments be on be.batch_id = exam_assignments.batch_id
      where e.id = exam_assignments.exam_id and e.is_published and be.student_id = (select auth.uid()) and be.is_active));

drop policy "exam_assignments_staff_manage" on public.exam_assignments;
create policy "exam_assignments_exam_owner_manage" on public.exam_assignments for all to authenticated
  using ((select public.is_lms_admin()) or exists (select 1 from public.exams e where e.id = exam_assignments.exam_id
    and e.created_by = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'))
  with check ((select public.is_lms_admin()) or exists (select 1 from public.exams e where e.id = exam_assignments.exam_id
    and e.created_by = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));

drop policy "exam_questions_read_assigned" on public.exam_questions;
create policy "exam_questions_read_related" on public.exam_questions for select to authenticated
  using ((select public.is_lms_admin())
    or exists (select 1 from public.exams e where e.id = exam_questions.exam_id and e.created_by = (select auth.uid()))
    or exists (select 1 from public.exam_assignments ea join public.batches b on b.id = ea.batch_id
      where ea.exam_id = exam_questions.exam_id and b.lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.exam_assignments ea join public.batch_enrollments be on be.batch_id = ea.batch_id
      join public.exams e on e.id = ea.exam_id where ea.exam_id = exam_questions.exam_id and e.is_published
        and be.student_id = (select auth.uid()) and be.is_active));

drop policy "exam_questions_staff_manage" on public.exam_questions;
create policy "exam_questions_exam_owner_manage" on public.exam_questions for all to authenticated
  using ((select public.is_lms_admin()) or exists (select 1 from public.exams e where e.id = exam_questions.exam_id
    and e.created_by = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'))
  with check ((select public.is_lms_admin()) or exists (select 1 from public.exams e where e.id = exam_questions.exam_id
    and e.created_by = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));

drop policy "submissions_read_owner_or_staff" on public.exam_submissions;
create policy "submissions_read_owner_or_assigned_staff" on public.exam_submissions for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_lms_admin())
    or exists (select 1 from public.parent_student_links l where l.parent_id = (select auth.uid())
      and l.student_id = exam_submissions.student_id and l.is_active)
    or exists (select 1 from public.exam_assignments ea join public.batches b on b.id = ea.batch_id
      where ea.exam_id = exam_submissions.exam_id and b.lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));

drop policy "live_classes_read_assigned" on public.live_classes;
create policy "live_classes_read_related" on public.live_classes for select to authenticated
  using ((select public.is_lms_admin())
    or (teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.batch_enrollments be where be.batch_id = live_classes.batch_id
      and be.student_id = (select auth.uid()) and be.is_active and (select public.current_lms_role()) = 'STUDENT')
    or exists (select 1 from public.parent_student_links l join public.batch_enrollments be on be.student_id = l.student_id
      where l.parent_id = (select auth.uid()) and l.is_active and be.batch_id = live_classes.batch_id and be.is_active));
drop policy "live_classes_staff_manage" on public.live_classes;
create policy "live_classes_assigned_staff_manage" on public.live_classes for all to authenticated
  using ((select public.is_lms_admin()) or (teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'))
  with check ((select public.is_lms_admin()) or (teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));

drop policy "announcements_staff_manage" on public.announcements;
create policy "announcements_branch_staff_manage" on public.announcements for all to authenticated
  using ((select public.is_lms_admin()) or (
    author_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.branch_id = announcements.branch_id)
  ))
  with check ((select public.is_lms_admin()) or (
    author_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.branch_id = announcements.branch_id)
  ));
