# Kanavugal LMS launch blueprint

This is the launch checklist and product map. **Do not load real student, exam, or fee data until the release gates below pass.** Invite-only accounts and the first-owner bootstrap are already in place. SMTP is intentionally deferred at the owner's request.

## 1) Simple navigation map

- **Home** — role-specific summary, next class, outstanding work, recent notices.
- **Learn** — enrolled courses, lessons/files, progress.
- **Exams** — assigned tests, attempts, results; staff question bank, test setup and grading.
- **Schedule** — role-authorized live classes, links and recordings.
- **Attendance** — teacher takes attendance; students/guardians see only related records.
- **Notices** — branch/role-targeted announcements.
- **Fees** — student/guardian read-only balances; admin maintains records. No payment collection until a payment provider and reconciliation process are approved.
- **Admin** — account invites/approvals, branches/batches, course assignments, guardian links, audit history.
- **Account** — profile, password recovery, sign out.

Menu items are filtered by role for ease of use; **Postgres RLS remains the authority** and must reject every unauthorized read/write regardless of UI.

## 2) Build and release phases

### Phase A — Identity and safe onboarding
- Keep public signup disabled; server-side invitation only.
- Confirm email, create password, reset password, expire/reissue invites, pending/approved/suspended states.
- Admin invites non-admin roles; owner bootstrap is one-time and address-specific.
- Test two identities per role, account revocation, route access, and RLS denial.
- SMTP stays blocked until the owner configures/verifies a sender.

### Phase B — Academy structure and access
- Admin manages confirmed branches, batches, staff, student placements, parent/student links, batch-course assignments.
- Enforce teacher ownership/assigned-batch boundaries and student/guardian relationship boundaries.
- Record access changes/invites in audit history.

### Phase C — Teaching and content
- Staff create courses and ordered modules; publish/unpublish controls student visibility.
- Private object storage for course files; signed/authorized access only, upload size/type limits, no public buckets.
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

### Phase F — Finance and guardian views
- Admin-maintained fee ledger; student/linked guardian read-only views. Validate currency, amount, paid amount, status transitions and audit history.
- Online payments are out of scope until the owner chooses a provider and settlement/refund policy.
- Guardian links are explicit, approved, and revocable; guardian data never grants broader student access.

### Phase G — Launch verification and operations
- Test role matrix and RLS with isolated synthetic users and records; include negative tests.
- Test invite/reset delivery after SMTP setup, production redirects, Vercel build/deploy, database migrations, private storage, backups/restore, monitoring, rate limits, and incident contact.
- Confirm privacy notice, data-retention/deletion/export process, academy owner, branch roster, approved identities/content, and go-live sign-off.

## 3) Release gates (all required before real data)

- [ ] SMTP verified and invitation/password-reset round trips tested.
- [ ] First owner invited/confirmed and bootstrap verified exactly once.
- [ ] Approved roster and branch/batch/course data reviewed; no sample or unapproved spreadsheet rows imported.
- [ ] Database-backed workflows replace demo/local persistence for every production screen.
- [ ] RLS integration matrix passes for admin, teacher, student, parent, suspended, and anonymous sessions.
- [ ] Private storage, exam grading/result release, attendance, notices, fee views, and guardian links have negative authorization tests.
- [ ] Production env/redirects, backups/restore, monitoring, privacy and support processes reviewed.
- [ ] Owner explicitly approves launch.

## 4) Owner-provided decisions/data

Do not send secrets in chat. Configure SMTP inside Supabase. Before real onboarding/import, provide only confirmed, approved branch and roster data, who may approve users, real batch/course definitions, and the academy's retention/privacy/support details. Confirm whether fees are **ledger-only** for the first release (recommended) or whether payment collection is in scope; never send payment-provider secrets here.

## 5) Current implementation status

- Implemented in this build: role-filtered navigation; course/lesson authoring and enrolled learning progress; atomic multi-question MCQ/descriptive exam setup, student attempts, server-side objective grading, descriptive grading queue and result release; batch attendance, class schedules, branch/batch setup, branch notices, fee ledger, guardian links/child lookup, batch enrolment, invite-only auth and admin access.
- Security additions applied to the approved Supabase project: attendance RLS; objective marks hidden from direct `exam_submissions` reads; students can only write progress for enrolled modules; result scores are returned through a release-aware RPC; staff use narrow roster, grading, and descriptive-answer RPCs; catalog reads are scoped to assignments/relationships. The `admin-invite-user` Edge Function keeps service credentials server-side. Migrations `202611240004`–`202611240009` are listed as executed in Supabase migration history.
- Still needed: private storage bucket/upload/signing workflow; richer exam rubrics and reporting; fees policy/payment integration decision; automated multi-role RLS/browser tests; SMTP provider setup; operational, privacy, backup/restore, accessibility and support readiness.
- The project currently has no profiles/branches/courses/exams. The new screens therefore have empty states. Do not import unapproved spreadsheets or use real learner records until the test matrix and owner sign-off are complete.
