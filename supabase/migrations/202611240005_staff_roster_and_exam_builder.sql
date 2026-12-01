-- Narrow staff roster RPC: teachers can only see active students in their batches.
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
  select p.id, p.email, p.full_name
  from public.batch_enrollments be join public.profiles p on p.id = be.student_id
  where be.batch_id = target_batch_id and be.is_active
  order by p.full_name, p.email;
end;
$$;
revoke all on function public.list_batch_students(uuid) from public, anon;
grant execute on function public.list_batch_students(uuid) to authenticated;

-- Atomic single-question objective exam setup. The answer key is inserted only
-- server-side, and teachers may only assign their own lead-teacher batches.
create or replace function public.create_exam_with_mcq(
  exam_title text,
  exam_description text,
  exam_duration_minutes integer,
  exam_scheduled_at timestamptz,
  exam_subject text,
  exam_chapter text,
  question_prompt text,
  question_options jsonb,
  correct_answer text,
  positive_marks numeric,
  negative_marks numeric,
  target_batch_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  created_exam_id uuid;
  created_question_id uuid;
begin
  if (select public.current_lms_role()) is null or (select public.current_lms_role()) not in ('TEACHER', 'ADMIN') then
    raise exception 'Approved staff access required' using errcode = '42501';
  end if;
  if nullif(trim(exam_title), '') is null or length(trim(exam_title)) > 160 then raise exception 'Enter an exam title of 1–160 characters'; end if;
  if exam_duration_minutes < 1 or exam_duration_minutes > 300 then raise exception 'Exam duration must be 1–300 minutes'; end if;
  if nullif(trim(question_prompt), '') is null then raise exception 'Question prompt is required'; end if;
  if jsonb_typeof(question_options) is distinct from 'array' or jsonb_array_length(question_options) not between 2 and 6 then raise exception 'Provide 2–6 answer options'; end if;
  if positive_marks <= 0 or negative_marks < 0 then raise exception 'Marks must be positive and penalty cannot be negative'; end if;
  if not exists (select 1 from jsonb_array_elements(question_options) option where option ->> 'value' = correct_answer) then raise exception 'Correct answer must match an answer option'; end if;
  if (select public.current_lms_role()) = 'TEACHER' and not exists (
    select 1 from public.batches b where b.id = target_batch_id and b.lead_teacher_id = (select auth.uid())
  ) then raise exception 'Teacher may assign exams only to their own batches' using errcode = '42501'; end if;
  if not exists (select 1 from public.batches b where b.id = target_batch_id and b.is_active) then raise exception 'Active batch not found'; end if;

  insert into public.exams(created_by, title, description, duration_minutes, scheduled_at, total_marks)
  values ((select auth.uid()), trim(exam_title), coalesce(exam_description, ''), exam_duration_minutes,
    exam_scheduled_at, positive_marks) returning id into created_exam_id;
  insert into public.questions(created_by, question_type, subject, chapter, prompt, options, positive_marks, negative_marks)
  values ((select auth.uid()), 'MCQ_SINGLE', coalesce(nullif(trim(exam_subject), ''), 'General'),
    coalesce(nullif(trim(exam_chapter), ''), ''), trim(question_prompt), question_options, positive_marks, negative_marks)
  returning id into created_question_id;
  insert into public.question_answer_keys(question_id, answer) values (created_question_id, to_jsonb(correct_answer));
  insert into public.exam_questions(exam_id, question_id, position) values (created_exam_id, created_question_id, 1);
  insert into public.exam_assignments(exam_id, batch_id) values (created_exam_id, target_batch_id);
  insert into public.audit_events(actor_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'exam.created', 'exam', created_exam_id::text,
    jsonb_build_object('batch_id', target_batch_id, 'objective_questions', 1));
  return created_exam_id;
end;
$$;
revoke all on function public.create_exam_with_mcq(text, text, integer, timestamptz, text, text, text, jsonb, text, numeric, numeric, uuid) from public, anon;
grant execute on function public.create_exam_with_mcq(text, text, integer, timestamptz, text, text, text, jsonb, text, numeric, numeric, uuid) to authenticated;
