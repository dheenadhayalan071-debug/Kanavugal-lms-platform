-- Attendance tables with batch-scoped RLS, plus server-side objective grading.
create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  session_date date not null,
  topic text not null default '',
  created_at timestamptz not null default now(),
  unique(batch_id, session_date, topic)
);
create index attendance_sessions_batch_date_idx on public.attendance_sessions(batch_id, session_date desc);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
  marked_by uuid not null references public.profiles(id) on delete restrict,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(session_id, student_id)
);
create index attendance_records_student_idx on public.attendance_records(student_id, session_id);
create trigger attendance_records_updated_at before update on public.attendance_records
  for each row execute function public.set_updated_at();

alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;
grant select, insert, update, delete on public.attendance_sessions, public.attendance_records to authenticated;

create policy "attendance_sessions_read_related" on public.attendance_sessions for select to authenticated
  using ((select public.is_lms_admin())
    or exists (select 1 from public.batches b where b.id = attendance_sessions.batch_id
      and b.lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.batch_enrollments be where be.batch_id = attendance_sessions.batch_id
      and be.student_id = (select auth.uid()) and be.is_active)
    or exists (select 1 from public.parent_student_links l join public.batch_enrollments be on be.student_id = l.student_id
      where l.parent_id = (select auth.uid()) and l.is_active and be.batch_id = attendance_sessions.batch_id and be.is_active));
create policy "attendance_sessions_staff_manage_assigned" on public.attendance_sessions for all to authenticated
  using ((select public.is_lms_admin()) or ((select public.current_lms_role()) = 'TEACHER' and exists (
    select 1 from public.batches b where b.id = attendance_sessions.batch_id and b.lead_teacher_id = (select auth.uid())
  )))
  with check ((select public.is_lms_admin()) or ((select public.current_lms_role()) = 'TEACHER'
    and created_by = (select auth.uid()) and exists (
      select 1 from public.batches b where b.id = attendance_sessions.batch_id and b.lead_teacher_id = (select auth.uid())
    )));

create policy "attendance_records_read_related" on public.attendance_records for select to authenticated
  using ((select public.is_lms_admin())
    or student_id = (select auth.uid())
    or exists (select 1 from public.attendance_sessions s join public.batches b on b.id = s.batch_id
      where s.id = attendance_records.session_id and b.lead_teacher_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER')
    or exists (select 1 from public.parent_student_links l where l.parent_id = (select auth.uid())
      and l.student_id = attendance_records.student_id and l.is_active));
create policy "attendance_records_staff_manage_assigned" on public.attendance_records for all to authenticated
  using ((select public.is_lms_admin()) or ((select public.current_lms_role()) = 'TEACHER' and exists (
    select 1 from public.attendance_sessions s join public.batches b on b.id = s.batch_id
    where s.id = attendance_records.session_id and b.lead_teacher_id = (select auth.uid())
  )))
  with check ((select public.is_lms_admin()) or ((select public.current_lms_role()) = 'TEACHER'
    and marked_by = (select auth.uid()) and exists (
      select 1 from public.attendance_sessions s join public.batches b on b.id = s.batch_id
      join public.batch_enrollments be on be.batch_id = b.id and be.student_id = attendance_records.student_id and be.is_active
      where s.id = attendance_records.session_id and b.lead_teacher_id = (select auth.uid())
    )));

-- Objective marks are computed in the database from isolated answer keys. Students
-- cannot edit submission state or grade columns through PostgREST.
create or replace function public.submit_exam_submission(target_submission_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  submission_row public.exam_submissions%rowtype;
  objective_marks numeric(8,2);
  has_descriptive boolean;
  next_status public.submission_status;
begin
  if (select public.current_lms_role()) is distinct from 'STUDENT' then
    raise exception 'Approved student access required' using errcode = '42501';
  end if;
  select * into submission_row from public.exam_submissions
  where id = target_submission_id and student_id = (select auth.uid())
    and status = 'IN_PROGRESS' for update;
  if not found then raise exception 'Active submission not found'; end if;
  if now() > submission_row.started_at + make_interval(mins => (
    select e.duration_minutes from public.exams e where e.id = submission_row.exam_id
  )) then
    raise exception 'The allowed exam time has expired' using errcode = '22023';
  end if;
  select least(submission_row.max_score, greatest(0, coalesce(sum(case
      when q.question_type in ('MCQ_SINGLE', 'NUMERICAL') then
        case when a.answer is null then 0 when a.answer = k.answer then q.positive_marks else -q.negative_marks end
      else 0 end), 0))),
    coalesce(bool_or(q.question_type = 'DESCRIPTIVE'), false)
  into objective_marks, has_descriptive
  from public.exam_questions eq
  join public.questions q on q.id = eq.question_id
  left join public.question_answer_keys k on k.question_id = q.id
  left join public.submission_answers a on a.question_id = q.id and a.submission_id = target_submission_id
  where eq.exam_id = submission_row.exam_id;
  next_status := case when has_descriptive then 'SUBMITTED'::public.submission_status else 'EVALUATED'::public.submission_status end;
  update public.exam_submissions
  set status = next_status,
      submitted_at = now(),
      mcq_score = objective_marks,
      descriptive_score = 0,
      total_score = objective_marks,
      graded_by = case when has_descriptive then null else (select auth.uid()) end,
      graded_at = case when has_descriptive then null else now() end
  where id = target_submission_id;
end;
$$;

-- Teachers may grade descriptive responses but cannot replace database-computed
-- objective marks. Existing RPC signature retained for compatibility.
create or replace function public.staff_grade_submission(
  target_submission_id uuid,
  next_mcq_score numeric,
  next_descriptive_score numeric
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  max_allowed numeric;
  objective_allowed numeric;
begin
  if not coalesce((select public.is_lms_staff()), false) then
    raise exception 'Teacher or administrator access required' using errcode = '42501';
  end if;
  if next_descriptive_score < 0 then raise exception 'Scores cannot be negative'; end if;
  select max_score, mcq_score into max_allowed, objective_allowed
  from public.exam_submissions where id = target_submission_id and status in ('SUBMITTED', 'EVALUATED') for update;
  if not found then raise exception 'Submitted attempt not found'; end if;
  if next_mcq_score is distinct from objective_allowed then
    raise exception 'Objective marks are calculated by the system and cannot be changed by graders' using errcode = '42501';
  end if;
  if (select public.current_lms_role()) = 'TEACHER' and not exists (
    select 1 from public.exam_submissions s
    join public.exam_assignments ea on ea.exam_id = s.exam_id
    join public.batches b on b.id = ea.batch_id
    where s.id = target_submission_id and b.lead_teacher_id = (select auth.uid())
  ) then
    raise exception 'This submission is not assigned to your batch' using errcode = '42501';
  end if;
  if objective_allowed + next_descriptive_score > max_allowed then raise exception 'Score exceeds the maximum'; end if;
  update public.exam_submissions
  set descriptive_score = next_descriptive_score,
      total_score = objective_allowed + next_descriptive_score,
      status = 'EVALUATED', graded_by = (select auth.uid()), graded_at = now()
  where id = target_submission_id;
end;
$$;

-- Score columns are withheld from direct table reads; even an authenticated student
-- cannot bypass the result-release flag. Staff use the result RPC below.
revoke select on public.exam_submissions from authenticated;
grant select (id, exam_id, student_id, status, started_at, submitted_at, graded_by, graded_at) on public.exam_submissions to authenticated;

create or replace function public.read_exam_result(target_submission_id uuid)
returns table (
  submission_id uuid,
  status public.submission_status,
  mcq_score numeric,
  descriptive_score numeric,
  total_score numeric,
  max_score numeric,
  graded_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  submission_row record;
  can_read boolean;
begin
  select s.*, e.results_released into submission_row
  from public.exam_submissions s join public.exams e on e.id = s.exam_id
  where s.id = target_submission_id;
  if not found then raise exception 'Result not found'; end if;
  can_read := coalesce((select public.is_lms_admin()), false)
    or exists (select 1 from public.exam_assignments ea join public.batches b on b.id = ea.batch_id
      where ea.exam_id = submission_row.exam_id and b.lead_teacher_id = (select auth.uid())
        and (select public.current_lms_role()) = 'TEACHER')
    or (submission_row.results_released and (
      submission_row.student_id = (select auth.uid())
      or exists (select 1 from public.parent_student_links l where l.parent_id = (select auth.uid())
        and l.student_id = submission_row.student_id and l.is_active)
    ));
  if not can_read then raise exception 'Result is not available for this account' using errcode = '42501'; end if;
  return query select submission_row.id, submission_row.status, submission_row.mcq_score,
    submission_row.descriptive_score, submission_row.total_score, submission_row.max_score, submission_row.graded_at;
end;
$$;
revoke all on function public.read_exam_result(uuid) from public, anon;
grant execute on function public.read_exam_result(uuid) to authenticated;
