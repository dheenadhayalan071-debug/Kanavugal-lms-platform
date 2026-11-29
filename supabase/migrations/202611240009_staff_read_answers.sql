-- Let assigned staff review submitted written responses without granting broad table access.
create or replace function public.staff_read_submission_answers(target_submission_id uuid)
returns table(question_id uuid, prompt text, question_type public.question_type, answer jsonb, positive_marks numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  target_exam_id uuid;
begin
  if not coalesce((select public.is_lms_staff()), false) then raise exception 'Approved staff access required' using errcode = '42501'; end if;
  select s.exam_id into target_exam_id from public.exam_submissions s where s.id = target_submission_id;
  if target_exam_id is null then raise exception 'Submission not found'; end if;
  if (select public.current_lms_role()) = 'TEACHER' and not exists (
    select 1 from public.exam_assignments ea join public.batches b on b.id = ea.batch_id
    where ea.exam_id = target_exam_id and b.lead_teacher_id = (select auth.uid())
  ) then raise exception 'Submission is not assigned to your batch' using errcode = '42501'; end if;
  return query
    select q.id, q.prompt, q.question_type, sa.answer, q.positive_marks
    from public.submission_answers sa
    join public.questions q on q.id = sa.question_id
    where sa.submission_id = target_submission_id and q.question_type = 'DESCRIPTIVE'
    order by q.id;
end;
$$;
revoke all on function public.staff_read_submission_answers(uuid) from public, anon;
grant execute on function public.staff_read_submission_answers(uuid) to authenticated;
