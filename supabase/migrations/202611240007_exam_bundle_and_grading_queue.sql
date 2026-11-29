-- Create an entire mixed objective/descriptive assessment in one transaction.
create or replace function public.create_exam_bundle(
  exam_title text,
  exam_description text,
  exam_duration_minutes integer,
  exam_scheduled_at timestamptz,
  target_batch_id uuid,
  exam_questions_input jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  created_exam_id uuid;
  created_question_id uuid;
  item jsonb;
  item_type public.question_type;
  item_options jsonb;
  item_answer text;
  item_marks numeric;
  item_negative numeric;
  max_marks numeric := 0;
  item_position integer := 0;
begin
  if (select public.current_lms_role()) is null or (select public.current_lms_role()) not in ('TEACHER', 'ADMIN') then
    raise exception 'Approved staff access required' using errcode = '42501';
  end if;
  if nullif(trim(exam_title), '') is null or length(trim(exam_title)) > 160 then raise exception 'Enter an exam title of 1–160 characters'; end if;
  if exam_duration_minutes < 1 or exam_duration_minutes > 300 then raise exception 'Exam duration must be 1–300 minutes'; end if;
  if jsonb_typeof(exam_questions_input) is distinct from 'array' or jsonb_array_length(exam_questions_input) not between 1 and 100 then raise exception 'Provide 1–100 questions'; end if;
  if (select public.current_lms_role()) = 'TEACHER' and not exists (
    select 1 from public.batches b where b.id = target_batch_id and b.lead_teacher_id = (select auth.uid()) and b.is_active
  ) then raise exception 'Teacher may assign exams only to their own active batches' using errcode = '42501'; end if;
  if not exists (select 1 from public.batches b where b.id = target_batch_id and b.is_active) then raise exception 'Active batch not found'; end if;

  for item in select value from jsonb_array_elements(exam_questions_input) loop
    item_type := (item ->> 'question_type')::public.question_type;
    item_marks := (item ->> 'positive_marks')::numeric;
    item_negative := coalesce((item ->> 'negative_marks')::numeric, 0);
    if nullif(trim(item ->> 'prompt'), '') is null or item_marks <= 0 or item_negative < 0 then raise exception 'Each question needs a prompt, positive marks, and a non-negative penalty'; end if;
    if item_type = 'MCQ_SINGLE' then
      item_options := item -> 'options'; item_answer := item ->> 'correct_answer';
      if jsonb_typeof(item_options) is distinct from 'array' or jsonb_array_length(item_options) not between 2 and 6 then raise exception 'Each multiple-choice question needs 2–6 options'; end if;
      if not exists (select 1 from jsonb_array_elements(item_options) option where option ->> 'value' = item_answer) then raise exception 'Correct answer must match an option'; end if;
    elsif item_type = 'DESCRIPTIVE' then
      item_options := '[]'::jsonb;
    else
      raise exception 'Only MCQ and descriptive questions are supported in this builder';
    end if;
    max_marks := max_marks + item_marks;
  end loop;

  insert into public.exams(created_by, title, description, duration_minutes, scheduled_at, total_marks)
  values ((select auth.uid()), trim(exam_title), coalesce(exam_description, ''), exam_duration_minutes, exam_scheduled_at, max_marks)
  returning id into created_exam_id;
  for item in select value from jsonb_array_elements(exam_questions_input) loop
    item_position := item_position + 1;
    item_type := (item ->> 'question_type')::public.question_type;
    item_marks := (item ->> 'positive_marks')::numeric;
    item_negative := coalesce((item ->> 'negative_marks')::numeric, 0);
    item_options := case when item_type = 'DESCRIPTIVE' then '[]'::jsonb else item -> 'options' end;
    insert into public.questions(created_by, question_type, subject, chapter, prompt, options, positive_marks, negative_marks)
    values ((select auth.uid()), item_type, coalesce(nullif(trim(item ->> 'subject'), ''), 'General'),
      coalesce(nullif(trim(item ->> 'chapter'), ''), ''), trim(item ->> 'prompt'), item_options, item_marks, item_negative)
    returning id into created_question_id;
    if item_type = 'MCQ_SINGLE' then
      insert into public.question_answer_keys(question_id, answer) values (created_question_id, to_jsonb(item ->> 'correct_answer'));
    end if;
    insert into public.exam_questions(exam_id, question_id, position) values (created_exam_id, created_question_id, item_position);
  end loop;
  insert into public.exam_assignments(exam_id, batch_id) values (created_exam_id, target_batch_id);
  insert into public.audit_events(actor_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'exam.created', 'exam', created_exam_id::text,
    jsonb_build_object('batch_id', target_batch_id, 'question_count', item_position, 'max_marks', max_marks));
  return created_exam_id;
end;
$$;
revoke all on function public.create_exam_bundle(text, text, integer, timestamptz, uuid, jsonb) from public, anon;
grant execute on function public.create_exam_bundle(text, text, integer, timestamptz, uuid, jsonb) to authenticated;

create or replace function public.staff_list_exam_submissions(target_exam_id uuid)
returns table(submission_id uuid, exam_id uuid, student_id uuid, student_name text, status public.submission_status, mcq_score numeric, descriptive_score numeric, total_score numeric, max_score numeric, results_released boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce((select public.is_lms_staff()), false) then raise exception 'Approved staff access required' using errcode = '42501'; end if;
  if (select public.current_lms_role()) = 'TEACHER' and not exists (
    select 1 from public.exam_assignments ea join public.batches b on b.id = ea.batch_id
    where ea.exam_id = target_exam_id and b.lead_teacher_id = (select auth.uid())
  ) then raise exception 'Exam is not assigned to your batch' using errcode = '42501'; end if;
  return query select s.id, s.exam_id, s.student_id, coalesce(p.full_name, p.email), s.status,
    s.mcq_score, s.descriptive_score, s.total_score, s.max_score, e.results_released
  from public.exam_submissions s join public.profiles p on p.id = s.student_id
  join public.exams e on e.id = s.exam_id
  where s.exam_id = target_exam_id order by s.started_at desc;
end;
$$;
revoke all on function public.staff_list_exam_submissions(uuid) from public, anon;
grant execute on function public.staff_list_exam_submissions(uuid) to authenticated;
