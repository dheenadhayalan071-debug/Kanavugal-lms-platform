# Kanavugal LMS launch blueprint

This is the launch checklist and product map. **Do not load real student, exam, or fee data until the release gates below pass.** Public signup stays disabled. The first admin is created manually in Supabase; after that, the admin creates active student, teacher, and parent accounts with generated usernames and passwords. SMTP is intentionally deferred; it is not needed for this username/password flow.

## 1) Simple navigation map

- **Home** — role-specific summary, next class, outstanding work, recent notices.
- **Learn** — enrolled courses, lessons/files, progress.
- **Exams** — assigned tests, attempts, results; staff question bank, test setup and grading.
- **Schedule** — role-authorized live classes, links and recordings.
- **Attendance** — teacher takes attendance; students/guardians see only related records.
- **Notices** — branch/role-targeted announcements.
- **Admin** — guided setup checklist, account creation and password resets, branches/batches, course assignments, guardian links, audit history.
- **Account** — profile, password recovery, sign out.

Menu items are filtered by role for ease of use; **Postgres RLS remains the authority** and must reject every unauthorized read/write regardless of UI.

## 2) Build and release phases

### Phase A — Identity and safe onboarding
- Keep public signup disabled. Create the first admin manually in Supabase; the owner bootstrap is one-time and address-specific.
- Admin creates Student, Teacher, and Parent accounts with generated usernames (`STU-…`, `TCH-…`, `PAR-…`) and passwords. Accounts are active immediately; no email or SMTP is required.
- Admin can reset non-admin passwords in the LMS. Passwords are not recoverable from the database; the admin sets a new one and gives it directly to the person.
- Keep email invitations/recovery as an optional future path that requires verified SMTP.
- Test local-account creation, username sign-in, password reset, account suspension, route access, and RLS denial in a separate test project.

### Phase B — Academy structure and access
- Admin manages confirmed branches, batches, staff, student placements, parent/student links, batch-course assignments.
- Enforce teacher ownership/assigned-batch boundaries and student/guardian relationship boundaries.
- Record access changes/invites in audit history.

### Phase C — Teaching and content
- Staff create courses and ordered modules; publish/unpublish controls student visibility.
- Implemented: private course-material bucket, per-module uploads, file-type/size validation, temporary signed access, and role/assignment-scoped object policies. Keep the bucket private; test student/guardian access after both course and module are published.
- Student course access must come from active batch/course enrolment; progress writes only affect the signed-in learner.

### Phase D — Assessment
- Staff create questions and answer keys separately; assign exams to batches.
- Student attempts only for published/assigned exams, time limits enforced server-side, immutable submitted answers.
- Auto-grade supported objective items in Postgres; descriptive items remain pending until an assigned teacher grades them. Release results explicitly.
- Verify no student/parent query can read keys, another learner's answers, or unreleased results.

### Phase E — Classroom operations
- Staff schedule live classes; meeting links visible only to assigned learners/guardians and authorized staff.
- Attendance sessions and records scoped to the assigned batch; keep a change/audit trail.
- Notices scoped by branch and audience.

### Phase F — Guardian views
- Guardian links are explicit, approved, and revocable; guardian data never grants broader student access.
- Fees and payments are excluded from the product navigation and first-release workflows, per the owner's decision.

### Phase G — Launch verification and operations
- Test role matrix and RLS with isolated synthetic users and records; include negative tests.
- Test username/password account creation and admin resets in a separate test project; test email invitation/reset delivery only if SMTP is configured. Verify production redirects, Vercel build/deploy, database migrations, private storage, backups/restore, monitoring, rate limits, and incident contact.
- Confirm privacy notice, data-retention/deletion/export process, academy owner, branch roster, approved identities/content, and go-live sign-off.

## 3) Release gates (all required before real data)

- [ ] Local account creation, generated username login, and admin password resets are tested in a separate test project; SMTP is a gate only if email delivery is enabled.
- [ ] First owner created manually/confirmed and bootstrap verified exactly once.
- [ ] Approved roster and branch/batch/course data reviewed; no sample or unapproved spreadsheet rows imported.
- [ ] Database-backed workflows replace demo/local persistence for every production screen.
- [ ] RLS integration matrix passes for admin, teacher, student, parent, suspended, and anonymous sessions.
- [ ] Private storage, exam grading/result release, attendance, notices, and guardian links have negative authorization tests.
- [ ] Production env/redirects, backups/restore, monitoring, privacy and support processes reviewed.
- [ ] Owner explicitly approves launch.

## 4) Owner-provided decisions/data

Do not send secrets in chat. SMTP is optional for the selected local-account flow. Before real onboarding/import, provide only confirmed, approved branch and roster data, who may approve users, real batch/course definitions, and the academy's retention/privacy/support details. Fees and payments are not included in the first release.

## 5) Current implementation status

- Implemented in this build: role-filtered navigation; Admin's live-data setup checklist; course/lesson authoring, private per-lesson file library, temporary secure downloads, and enrolled learning progress; atomic multi-question MCQ/descriptive exam setup, student attempts, server-side objective grading, descriptive grading queue and result release; batch attendance, class schedules, branch/batch setup, branch notices, guardian links/child lookup, batch enrolment, and admin-created username/password accounts.
- Security additions applied to the approved Supabase project: attendance RLS; objective marks hidden from direct `exam_submissions` reads; students can only write progress for enrolled modules; result scores are returned through a release-aware RPC; staff use narrow roster, grading, and descriptive-answer RPCs; catalog reads and course file storage are scoped to assignments/relationships. The `admin-create-local-account` Edge Function keeps service credentials server-side and supports secure admin-only account creation/password resets. Migrations `202611240004`–`202611240012` are listed as applied in Supabase migration history.
- Still needed: synthetic multi-role tests for private-file access and the local username/password flow, richer exam rubrics and reporting, plus operational, privacy, backup/restore, accessibility and support readiness. SMTP setup is only needed if the academy chooses email invitations or recovery. Fees/payments remain excluded from this release.
- The project currently has no profiles/branches/courses/exams. Production stays blank until academy details are verified; the Admin setup checklist reads current records and never creates sample data. Use only synthetic records in a separate test environment. Do not import unapproved spreadsheets or use real learner records until the test matrix and owner sign-off are complete.
