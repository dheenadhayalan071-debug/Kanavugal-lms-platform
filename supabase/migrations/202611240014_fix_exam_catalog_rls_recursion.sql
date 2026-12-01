-- Remove direct RLS policy cycles between exams, assignments, and questions.
-- These SECURITY DEFINER predicates inspect the related rows as the table owner,
-- while still applying the caller's own identity and LMS role checks.
create or replace function public.can_read_exam(target_exam_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.is_lms_admin()), false)
    or exists (
      select 1 from public.exams e
      where e.id = target_exam_id and e.created_by = (select auth.uid())
    )
    or exists (
      select 1
      from public.exam_assignments ea
      join public.exams e on e.id = ea.exam_id
      join public.batch_enrollments be on be.batch_id = ea.batch_id
      where ea.exam_id = target_exam_id
        and e.is_published
        and be.student_id = (select auth.uid())
        and be.is_active
        and (select public.current_lms_role()) = 'STUDENT'
    )
    or exists (
      select 1
      from public.exam_assignments ea
      join public.batches b on b.id = ea.batch_id
      where ea.exam_id = target_exam_id
        and b.lead_teacher_id = (select auth.uid())
        and (select public.current_lms_role()) = 'TEACHER'
    );
$$;

create or replace function public.can_read_exam_assignment(target_exam_id uuid, target_batch_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.is_lms_admin()), false)
    or exists (
      select 1 from public.exams e
      where e.id = target_exam_id and e.created_by = (select auth.uid())
    )
    or exists (
      select 1 from public.batches b
      where b.id = target_batch_id
        and b.lead_teacher_id = (select auth.uid())
        and (select public.current_lms_role()) = 'TEACHER'
    )
    or exists (
      select 1
      from public.exams e
      join public.batch_enrollments be on be.batch_id = target_batch_id
      where e.id = target_exam_id
        and e.is_published
        and be.student_id = (select auth.uid())
        and be.is_active
        and (select public.current_lms_role()) = 'STUDENT'
    );
$$;

create or replace function public.can_manage_exam(target_exam_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.is_lms_admin()), false)
    or exists (
      select 1 from public.exams e
      where e.id = target_exam_id
        and e.created_by = (select auth.uid())
        and (select public.current_lms_role()) = 'TEACHER'
    );
$$;

revoke all on function public.can_read_exam(uuid) from public, anon;
revoke all on function public.can_read_exam_assignment(uuid, uuid) from public, anon;
revoke all on function public.can_manage_exam(uuid) from public, anon;
grant execute on function public.can_read_exam(uuid) to authenticated;
grant execute on function public.can_read_exam_assignment(uuid, uuid) to authenticated;
grant execute on function public.can_manage_exam(uuid) to authenticated;

drop policy if exists "exams_read_assigned_or_owned" on public.exams;
create policy "exams_read_via_guarded_helper" on public.exams for select to authenticated
  using ((select public.can_read_exam(id)));

drop policy if exists "exam_assignments_read_related" on public.exam_assignments;
drop policy if exists "exam_assignments_exam_owner_manage" on public.exam_assignments;
create policy "exam_assignments_read_via_guarded_helper" on public.exam_assignments for select to authenticated
  using ((select public.can_read_exam_assignment(exam_id, batch_id)));
create policy "exam_assignments_exam_owner_manage" on public.exam_assignments for all to authenticated
  using ((select public.can_manage_exam(exam_id)))
  with check ((select public.can_manage_exam(exam_id)));

drop policy if exists "exam_questions_read_related" on public.exam_questions;
drop policy if exists "exam_questions_exam_owner_manage" on public.exam_questions;
create policy "exam_questions_read_via_guarded_helper" on public.exam_questions for select to authenticated
  using ((select public.can_read_exam(exam_id)));
create policy "exam_questions_exam_owner_manage" on public.exam_questions for all to authenticated
  using ((select public.can_manage_exam(exam_id)))
  with check ((select public.can_manage_exam(exam_id)));
