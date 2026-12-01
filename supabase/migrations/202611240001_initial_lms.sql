-- Kanavugal LMS foundation: authenticated profiles, academic content and secure RLS.
-- Roles/statuses are never accepted from client signup metadata. New auth.users are
-- created as pending students and can only be provisioned by an approved admin.

create type public.lms_role as enum ('STUDENT', 'TEACHER', 'PARENT', 'ADMIN');
create type public.account_status as enum ('PENDING', 'APPROVED', 'SUSPENDED');
create type public.question_type as enum ('MCQ_SINGLE', 'NUMERICAL', 'DESCRIPTIVE');
create type public.submission_status as enum ('IN_PROGRESS', 'SUBMITTED', 'EVALUATED');

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  city text not null,
  address text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint branch_code_format check (code ~ '^[A-Z0-9_-]{2,24}$')
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  phone text,
  role public.lms_role not null default 'STUDENT',
  status public.account_status not null default 'PENDING',
  branch_id uuid references public.branches(id) on delete set null,
  class_level text,
  academic_track text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_status_idx on public.profiles(role, status);
create index profiles_branch_idx on public.profiles(branch_id);

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  branch_id uuid not null references public.branches(id) on delete restrict,
  academic_track text not null,
  class_level text not null,
  academic_year text not null,
  schedule_summary text not null default '',
  lead_teacher_id uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index batches_branch_idx on public.batches(branch_id);
create index batches_teacher_idx on public.batches(lead_teacher_id);

create table public.batch_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  is_active boolean not null default true,
  enrolled_at timestamptz not null default now(),
  unique(student_id, batch_id)
);
create index batch_enrollments_batch_idx on public.batch_enrollments(batch_id);

create table public.parent_student_links (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  relationship text not null default 'Parent / Guardian',
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique(parent_id, student_id),
  constraint distinct_guardian_and_student check (parent_id <> student_id)
);
create index parent_links_student_idx on public.parent_student_links(student_id);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  subject text not null,
  class_level text not null,
  academic_track text not null,
  instructor_id uuid not null references public.profiles(id) on delete restrict,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index courses_instructor_idx on public.courses(instructor_id);

create table public.batch_courses (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(batch_id, course_id)
);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  position integer not null check (position > 0),
  content_type text not null check (content_type in ('VOD_LECTURE', 'PDF_MATERIAL', 'LIVE_CLASS')),
  description text not null default '',
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  media_url text,
  storage_path text,
  content text not null default '',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(course_id, position)
);
create index modules_course_idx on public.modules(course_id, position);

create table public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique(student_id, course_id)
);
create index course_enrollments_course_idx on public.course_enrollments(course_id);

create table public.module_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  module_id uuid not null references public.modules(id) on delete cascade,
  is_completed boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(student_id, module_id)
);

-- Correct answers are intentionally stored separately from question content so
-- student-facing question reads cannot reveal answer keys through PostgREST.
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  question_type public.question_type not null,
  subject text not null,
  chapter text not null default '',
  prompt text not null,
  options jsonb not null default '[]'::jsonb,
  positive_marks numeric(8,2) not null default 1 check (positive_marks >= 0),
  negative_marks numeric(8,2) not null default 0 check (negative_marks >= 0),
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint question_options_array check (jsonb_typeof(options) = 'array')
);
create index questions_author_idx on public.questions(created_by);

create table public.question_answer_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  answer jsonb not null,
  explanation text not null default '',
  updated_at timestamptz not null default now()
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text not null default '',
  duration_minutes integer not null check (duration_minutes > 0),
  scheduled_at timestamptz,
  total_marks numeric(8,2) not null default 0 check (total_marks >= 0),
  is_published boolean not null default false,
  results_released boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.exam_assignments (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  unique(exam_id, batch_id)
);
create index exam_assignments_batch_idx on public.exam_assignments(batch_id);

create table public.exam_questions (
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  position integer not null check (position > 0),
  primary key(exam_id, question_id),
  unique(exam_id, position)
);

create table public.exam_submissions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status public.submission_status not null default 'IN_PROGRESS',
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  mcq_score numeric(8,2) not null default 0,
  descriptive_score numeric(8,2) not null default 0,
  total_score numeric(8,2) not null default 0,
  max_score numeric(8,2) not null default 0,
  graded_by uuid references public.profiles(id) on delete set null,
  graded_at timestamptz,
  unique(exam_id, student_id)
);
create index exam_submissions_student_idx on public.exam_submissions(student_id);

create table public.submission_answers (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.exam_submissions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  answer jsonb,
  marked_for_review boolean not null default false,
  time_spent_seconds integer not null default 0 check (time_spent_seconds >= 0),
  unique(submission_id, question_id)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  message text not null,
  branch_id uuid references public.branches(id) on delete cascade,
  role_audience public.lms_role[],
  published_at timestamptz,
  created_at timestamptz not null default now()
);
create index announcements_published_idx on public.announcements(published_at desc);

create table public.live_classes (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  subject text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  meeting_url text,
  created_at timestamptz not null default now(),
  constraint valid_live_class_time check (ends_at is null or ends_at > starts_at)
);

create table public.fee_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  branch_id uuid references public.branches(id) on delete set null,
  academic_year text not null,
  total_amount numeric(12,2) not null check (total_amount >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0 and paid_amount <= total_amount),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'PENDING' check (status in ('PENDING', 'PARTIAL', 'PAID', 'OVERDUE')),
  receipt_reference text,
  updated_at timestamptz not null default now()
);
create index fee_records_student_idx on public.fee_records(student_id);

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- updated_at is maintained server-side for mutable records.
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['branches','profiles','batches','courses','modules','questions','exams','module_progress','fee_records'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Roles and statuses are set only by database policy/admin tooling, never user metadata.
create function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, email, full_name, role, status)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    'STUDENT',
    'PENDING'
  ) on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create function public.current_lms_role() returns public.lms_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and p.status = 'APPROVED'
$$;
create function public.is_lms_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_lms_role() = 'ADMIN', false)
$$;
create function public.is_lms_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_lms_role() in ('ADMIN', 'TEACHER'), false)
$$;

create function public.initialize_exam_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare exam_marks numeric;
begin
  if new.student_id is distinct from (select auth.uid())
     or (select public.current_lms_role()) is distinct from 'STUDENT' then
    raise exception 'Approved student access required' using errcode = '42501';
  end if;
  select e.total_marks into exam_marks
  from public.exams e
  where e.id = new.exam_id and e.is_published
    and exists (
      select 1 from public.exam_assignments ea
      join public.batch_enrollments be on be.batch_id = ea.batch_id
      where ea.exam_id = e.id and be.student_id = new.student_id and be.is_active
    );
  if not found then raise exception 'Exam is not assigned to this student'; end if;
  new.status := 'IN_PROGRESS';
  new.started_at := now();
  new.submitted_at := null;
  new.mcq_score := 0;
  new.descriptive_score := 0;
  new.total_score := 0;
  new.max_score := exam_marks;
  new.graded_by := null;
  new.graded_at := null;
  return new;
end;
$$;
create trigger initialize_exam_submission_before_insert
  before insert on public.exam_submissions
  for each row execute function public.initialize_exam_submission();

-- A student can only transition their own attempt from IN_PROGRESS to SUBMITTED.
create function public.submit_exam_submission(target_submission_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select public.current_lms_role()) is distinct from 'STUDENT' then
    raise exception 'Approved student access required' using errcode = '42501';
  end if;
  update public.exam_submissions
  set status = 'SUBMITTED', submitted_at = now()
  where id = target_submission_id and student_id = (select auth.uid()) and status = 'IN_PROGRESS';
  if not found then raise exception 'Active submission not found'; end if;
end;
$$;

-- Staff grading is a narrow RPC; students cannot write their own marks or status.
create function public.staff_grade_submission(
  target_submission_id uuid,
  next_mcq_score numeric,
  next_descriptive_score numeric
) returns void
language plpgsql security definer set search_path = '' as $$
declare max_allowed numeric;
begin
  if not coalesce((select public.is_lms_staff()), false) then
    raise exception 'Teacher or administrator access required' using errcode = '42501';
  end if;
  if next_mcq_score < 0 or next_descriptive_score < 0 then
    raise exception 'Scores cannot be negative';
  end if;
  if (select public.current_lms_role()) = 'TEACHER' and not exists (
    select 1 from public.exam_submissions s
    join public.exam_assignments ea on ea.exam_id = s.exam_id
    join public.batches b on b.id = ea.batch_id
    where s.id = target_submission_id and b.lead_teacher_id = (select auth.uid())
  ) then
    raise exception 'This submission is not assigned to your batch' using errcode = '42501';
  end if;
  select max_score into max_allowed from public.exam_submissions where id = target_submission_id;
  if not found then raise exception 'Submission not found'; end if;
  if next_mcq_score + next_descriptive_score > max_allowed then
    raise exception 'Score exceeds the maximum';
  end if;
  update public.exam_submissions
  set mcq_score = next_mcq_score,
      descriptive_score = next_descriptive_score,
      total_score = next_mcq_score + next_descriptive_score,
      status = 'EVALUATED',
      graded_by = (select auth.uid()),
      graded_at = now()
  where id = target_submission_id and status = 'SUBMITTED';
  if not found then raise exception 'Only submitted attempts can be graded'; end if;
end;
$$;

-- Admin-only account provisioning for already-created auth.users. This function
-- cannot create identities and refuses to grant ADMIN through the public client.
create function public.admin_set_user_access(
  target_user_id uuid,
  next_role public.lms_role,
  next_status public.account_status,
  next_branch_id uuid default null,
  next_class_level text default null,
  next_academic_track text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_lms_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if next_role = 'ADMIN' then
    raise exception 'Admin role grants must be performed through the approved owner workflow' using errcode = '42501';
  end if;
  update public.profiles
  set role = next_role,
      status = next_status,
      branch_id = next_branch_id,
      class_level = next_class_level,
      academic_track = next_academic_track,
      updated_at = now()
  where id = target_user_id;
  if not found then raise exception 'Profile not found'; end if;
  insert into public.audit_events(actor_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'profile.access.updated', 'profile', target_user_id::text,
          jsonb_build_object('role', next_role, 'status', next_status));
end;
$$;

-- Enable RLS everywhere; no anonymous access to LMS tables.
do $$
declare t text;
begin
  foreach t in array array[
    'branches','profiles','batches','batch_enrollments','parent_student_links',
    'courses','batch_courses','modules','course_enrollments','module_progress',
    'questions','question_answer_keys','exams','exam_assignments','exam_questions',
    'exam_submissions','submission_answers','announcements','live_classes','fee_records','audit_events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.branches, public.profiles, public.batches, public.batch_enrollments,
  public.parent_student_links, public.courses, public.batch_courses, public.modules,
  public.course_enrollments, public.module_progress, public.questions, public.question_answer_keys, public.exams,
  public.exam_assignments, public.exam_questions, public.exam_submissions,
  public.submission_answers, public.announcements, public.live_classes,
  public.fee_records to authenticated;
grant insert, update, delete on public.batch_enrollments, public.parent_student_links,
  public.courses, public.batch_courses, public.modules, public.course_enrollments,
  public.module_progress, public.questions, public.question_answer_keys,
  public.exams, public.exam_assignments, public.exam_questions,
  public.exam_submissions, public.submission_answers, public.announcements,
  public.live_classes, public.fee_records to authenticated;
grant select, insert on public.audit_events to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.current_lms_role() to authenticated;
grant execute on function public.is_lms_admin() to authenticated;
grant execute on function public.is_lms_staff() to authenticated;
grant execute on function public.admin_set_user_access(uuid, public.lms_role, public.account_status, uuid, text, text) to authenticated;
grant execute on function public.submit_exam_submission(uuid) to authenticated;
grant execute on function public.staff_grade_submission(uuid, numeric, numeric) to authenticated;

-- Helpers: profile rows are readable by self/admin; role mutation is only possible
-- through the security-definer admin RPC above (no direct UPDATE grants on profiles).
create policy "profiles_read_self_or_admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_lms_admin()));
create policy "branches_read_active" on public.branches for select to authenticated
  using (is_active or (select public.is_lms_admin()));
create policy "branches_admin_manage" on public.branches for all to authenticated
  using ((select public.is_lms_admin())) with check ((select public.is_lms_admin()));

create policy "batches_read_approved" on public.batches for select to authenticated
  using ((select public.current_lms_role()) is not null and (is_active or (select public.is_lms_admin())));
create policy "batches_staff_manage" on public.batches for all to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));
create policy "batch_enrollments_read_self_or_staff" on public.batch_enrollments for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_lms_staff()) or exists (
    select 1 from public.parent_student_links l where l.parent_id = (select auth.uid()) and l.student_id = batch_enrollments.student_id and l.is_active
  ));
create policy "batch_enrollments_admin_manage" on public.batch_enrollments for all to authenticated
  using ((select public.is_lms_admin())) with check ((select public.is_lms_admin()));
create policy "parent_links_read_related_or_admin" on public.parent_student_links for select to authenticated
  using (parent_id = (select auth.uid()) or student_id = (select auth.uid()) or (select public.is_lms_admin()));
create policy "parent_links_admin_manage" on public.parent_student_links for all to authenticated
  using ((select public.is_lms_admin())) with check ((select public.is_lms_admin()));

create policy "courses_read_published_or_staff" on public.courses for select to authenticated
  using ((is_published and (select public.current_lms_role()) is not null)
    or instructor_id = (select auth.uid()) or (select public.is_lms_admin()));
create policy "courses_staff_manage_own_or_admin" on public.courses for all to authenticated
  using ((select public.is_lms_admin()) or (instructor_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'))
  with check ((select public.is_lms_admin()) or (instructor_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));
create policy "batch_courses_read_approved" on public.batch_courses for select to authenticated
  using ((select public.current_lms_role()) is not null);
create policy "batch_courses_staff_manage" on public.batch_courses for all to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));
create policy "modules_read_published_or_staff" on public.modules for select to authenticated
  using ((is_published and exists (select 1 from public.courses c where c.id = modules.course_id and c.is_published))
    or exists (select 1 from public.courses c where c.id = course_id and c.instructor_id = (select auth.uid()))
    or (select public.is_lms_admin()));
create policy "modules_staff_manage" on public.modules for all to authenticated
  using ((select public.is_lms_admin()) or exists (select 1 from public.courses c where c.id = course_id and c.instructor_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'))
  with check ((select public.is_lms_admin()) or exists (select 1 from public.courses c where c.id = course_id and c.instructor_id = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));
create policy "course_enrollments_read_related" on public.course_enrollments for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_lms_admin()) or exists (
    select 1 from public.courses c where c.id = course_id and c.instructor_id = (select auth.uid())
  ));
create policy "course_enrollments_admin_manage" on public.course_enrollments for all to authenticated
  using ((select public.is_lms_admin())) with check ((select public.is_lms_admin()));
create policy "progress_read_related" on public.module_progress for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_lms_staff()) or exists (
    select 1 from public.parent_student_links l where l.parent_id = (select auth.uid()) and l.student_id = module_progress.student_id and l.is_active
  ));
create policy "progress_student_write_own" on public.module_progress for insert to authenticated
  with check (student_id = (select auth.uid()) and (select public.current_lms_role()) = 'STUDENT');
create policy "progress_student_update_own" on public.module_progress for update to authenticated
  using (student_id = (select auth.uid()) and (select public.current_lms_role()) = 'STUDENT')
  with check (student_id = (select auth.uid()) and (select public.current_lms_role()) = 'STUDENT');

create policy "questions_staff_read" on public.questions for select to authenticated
  using ((select public.is_lms_admin()) or created_by = (select auth.uid()) or is_shared);
create policy "questions_student_assigned_read" on public.questions for select to authenticated
  using (exists (
    select 1 from public.exam_questions eq
    join public.exams e on e.id = eq.exam_id
    join public.exam_assignments ea on ea.exam_id = eq.exam_id
    join public.batch_enrollments be on be.batch_id = ea.batch_id
    where eq.question_id = questions.id and e.is_published and be.student_id = (select auth.uid()) and be.is_active
  ));
create policy "questions_teacher_manage_own" on public.questions for all to authenticated
  using ((select public.is_lms_admin()) or (created_by = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'))
  with check ((select public.is_lms_admin()) or (created_by = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));
create policy "answer_keys_staff_only" on public.question_answer_keys for all to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));

create policy "exams_read_assigned_or_staff" on public.exams for select to authenticated
  using ((select public.is_lms_staff()) or exists (
    select 1 from public.exam_assignments ea join public.batch_enrollments be on be.batch_id = ea.batch_id
    where ea.exam_id = exams.id and exams.is_published and be.student_id = (select auth.uid()) and be.is_active
  ));
create policy "exams_staff_manage" on public.exams for all to authenticated
  using ((select public.is_lms_admin()) or (created_by = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'))
  with check ((select public.is_lms_admin()) or (created_by = (select auth.uid()) and (select public.current_lms_role()) = 'TEACHER'));
create policy "exam_assignments_read_assigned" on public.exam_assignments for select to authenticated
  using ((select public.is_lms_staff()) or exists (
    select 1 from public.exams e where e.id = exam_assignments.exam_id and e.is_published
  ) and exists (
    select 1 from public.batch_enrollments be where be.batch_id = exam_assignments.batch_id and be.student_id = (select auth.uid()) and be.is_active
  ));
create policy "exam_assignments_staff_manage" on public.exam_assignments for all to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));
create policy "exam_questions_read_assigned" on public.exam_questions for select to authenticated
  using ((select public.is_lms_staff()) or exists (
    select 1 from public.exam_assignments ea join public.batch_enrollments be on be.batch_id = ea.batch_id
    join public.exams e on e.id = ea.exam_id
    where ea.exam_id = exam_questions.exam_id and e.is_published and be.student_id = (select auth.uid()) and be.is_active
  ));
create policy "exam_questions_staff_manage" on public.exam_questions for all to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));
create policy "submissions_read_owner_or_staff" on public.exam_submissions for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_lms_staff()) or exists (
    select 1 from public.parent_student_links l where l.parent_id = (select auth.uid()) and l.student_id = exam_submissions.student_id and l.is_active
  ));
create policy "submissions_student_create_own" on public.exam_submissions for insert to authenticated
  with check (student_id = (select auth.uid()) and (select public.current_lms_role()) = 'STUDENT');
create policy "submissions_staff_grade" on public.exam_submissions for update to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));
create policy "submission_answers_read_owner_or_staff" on public.submission_answers for select to authenticated
  using (exists (select 1 from public.exam_submissions s where s.id = submission_id and
    (s.student_id = (select auth.uid()) or (select public.is_lms_staff()) or exists (
      select 1 from public.parent_student_links l where l.parent_id = (select auth.uid()) and l.student_id = s.student_id and l.is_active
    ))));
create policy "submission_answers_student_write_own" on public.submission_answers for insert to authenticated
  with check (exists (select 1 from public.exam_submissions s where s.id = submission_id and s.student_id = (select auth.uid()) and s.status = 'IN_PROGRESS'));
create policy "submission_answers_student_update_own" on public.submission_answers for update to authenticated
  using (exists (select 1 from public.exam_submissions s where s.id = submission_id and s.student_id = (select auth.uid()) and s.status = 'IN_PROGRESS'))
  with check (exists (select 1 from public.exam_submissions s where s.id = submission_id and s.student_id = (select auth.uid()) and s.status = 'IN_PROGRESS'));
create policy "submission_answers_staff_grade" on public.submission_answers for update to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));

create policy "announcements_read_published_audience" on public.announcements for select to authenticated
  using (published_at is not null and (role_audience is null or (select public.current_lms_role()) = any(role_audience))
    and (branch_id is null or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.branch_id = announcements.branch_id)));
create policy "announcements_staff_manage" on public.announcements for all to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));
create policy "live_classes_read_assigned" on public.live_classes for select to authenticated
  using ((select public.is_lms_staff()) or exists (
    select 1 from public.batch_enrollments be where be.batch_id = live_classes.batch_id and be.student_id = (select auth.uid()) and be.is_active
  ) or exists (select 1 from public.parent_student_links l join public.batch_enrollments be on be.student_id = l.student_id
    where l.parent_id = (select auth.uid()) and l.is_active and be.batch_id = live_classes.batch_id and be.is_active));
create policy "live_classes_staff_manage" on public.live_classes for all to authenticated
  using ((select public.is_lms_staff())) with check ((select public.is_lms_staff()));
create policy "fees_read_owner_or_admin" on public.fee_records for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_lms_admin()) or exists (
    select 1 from public.parent_student_links l where l.parent_id = (select auth.uid()) and l.student_id = fee_records.student_id and l.is_active
  ));
create policy "fees_admin_manage" on public.fee_records for all to authenticated
  using ((select public.is_lms_admin())) with check ((select public.is_lms_admin()));
create policy "audit_events_admin_read" on public.audit_events for select to authenticated
  using ((select public.is_lms_admin()));

-- Do not expose internal tables/functions to PostgREST's anonymous role.
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.initialize_exam_submission() from public, anon, authenticated;
revoke all on function public.current_lms_role() from public, anon;
revoke all on function public.is_lms_admin() from public, anon;
revoke all on function public.is_lms_staff() from public, anon;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.admin_set_user_access(uuid, public.lms_role, public.account_status, uuid, text, text) from public, anon;
revoke all on function public.submit_exam_submission(uuid) from public, anon;
revoke all on function public.staff_grade_submission(uuid, numeric, numeric) from public, anon;
revoke insert, update, delete on public.exam_submissions from authenticated;
grant insert (exam_id, student_id) on public.exam_submissions to authenticated;
revoke insert, update, delete on public.submission_answers from authenticated;
grant insert (submission_id, question_id, answer, marked_for_review, time_spent_seconds) on public.submission_answers to authenticated;
grant update (answer, marked_for_review, time_spent_seconds) on public.submission_answers to authenticated;
