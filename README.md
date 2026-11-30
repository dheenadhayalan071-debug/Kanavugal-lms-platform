# Kanavugal Academy LMS

A React + TypeScript learning-management system for students, teachers, parents, and administrators. The production workspace uses Supabase Auth, PostgreSQL/RLS, and an admin-managed local username/password flow so learners do not need individual email accounts. The academy owner creates the first admin manually in Supabase; that admin creates and places student, teacher, and parent accounts. Real academy data should only be entered after the separate test-project checks and academy details are confirmed.

> **Not production-ready yet.** Use only test accounts and synthetic data until the remaining data adapters, account onboarding, storage, deployment variables, and end-to-end authorization checks are complete. The application deliberately hides seeded LMS records whenever a live backend is configured.

## Run locally

Requirements: Node.js 22+ and npm.

```sh
npm ci
npm run dev
```

Without Supabase settings, the development server runs the isolated local demo. Production builds never enable demo authentication. Copy `.env.example` to `.env.local` to test live Auth against an explicitly chosen Supabase project:

```sh
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Only the Supabase publishable/legacy anon key belongs in a browser app. **Never** expose a service-role key, `sb_secret_*` key, Postgres password, or privileged credential through `VITE_*` variables.

## Local-only demo

The seeded identities use the shared passphrase `kanavugal2026`; these are synthetic demo accounts, not academy accounts. The demo UI is available only in Vite development mode without live Supabase settings. Do not reuse demo credentials for a real identity or import demo data into production.

## Live authentication and database

- `src/lib/supabase.ts` creates the browser client only from the public Supabase URL and publishable/anon key.
- Live sign-in accepts the first administrator's existing email/password and generated local usernames/passwords for accounts created by the administrator. Usernames map to a reserved, non-deliverable Auth identity; they do not require a mailbox or SMTP. The role selector and browser-stored demo session are not used in live mode.
- Public signups stay disabled. The first administrator is created manually in Supabase Auth and promoted through the one-time owner bootstrap. The admin-only `admin-create-local-account` Edge Function creates active Student/Teacher/Parent accounts, assigns roles and profile details, and can reset their passwords; credentials are never written to the profile. No admin signup toggle or self-service admin registration is exposed.
- `supabase/migrations/202611240001_initial_lms.sql` defines profiles, branches, batches, courses/modules, enrollments/progress, questions with isolated answer keys, exams/submissions, announcements, live classes, fees, audit events, database role helpers, and row-level security policies.
- Legacy invite-created Auth users receive a `PENDING` profile as a `STUDENT`; user metadata cannot set a role. New local accounts are created only by the approved admin Edge Function, get a generated `STU-`, `TCH-`, or `PAR-` username, and become `APPROVED` immediately. The first owner identity must be created manually from Supabase Auth Dashboard at the explicitly approved owner address; confirmed owner sign-in runs a one-time bootstrap only while no approved LMS admin exists.
- Production builds replace the demo fixture module with empty lists and do not ship demo account emails, passphrase, or seeded student records. Approved live users now get a role-aware navigation shell with database-backed courses/progress, course authoring with private course-file uploads, multi-question exams and server-side scoring, attendance, class scheduling, announcements, and academy setup. Fee and payment tabs are intentionally excluded from this release. Empty tables produce empty states rather than fake records.
- `/admin` provides a live-data setup checklist, account creation, role/access management, student batch enrolment, guardian links, and admin-set password resets. The checklist does not seed production records; academy data is added only after it is confirmed. The `admin-create-local-account` Edge Function verifies the caller's confirmed Auth session and approved ADMIN profile before using its server-only service key; the key is never sent to Vercel/browser code. The older `admin-invite-user` function remains for legacy email invites but is not used by the local account form.
- Attendance, grading queues, guardians, class links, learning data, and course files are protected by RLS and narrow security-definer RPCs. Migrations `202611240004`–`202611240010` cover LMS workflows and `202611240011` fixes recursive course-catalog RLS. `202611240012` adds generated username support and updates staff rosters. These changes were applied to the approved Supabase project; local SQL files are retained for review and reproducibility.
- Supabase SMTP is not required for admin-created username/password accounts. Email invitations and email password recovery still require a working mail provider. No real student/teacher/parent accounts, branches, courses, or exams have been added; test end-to-end account creation only in a separate test project.

## Commands

```sh
npm run dev        # Vite development server
npm run typecheck  # TypeScript validation
npm test           # pure LMS logic tests
npm run build      # production static build
npm run check      # typecheck + tests
```

## Remaining launch work

1. Add integration tests for each role and RLS boundary; exercise local account creation, username login, admin password reset, and class placement only in a separate test project.
2. Configure verified SMTP only if the academy wants email invitations or email-based recovery; the normal local-account flow is username/password and does not depend on SMTP.
3. Finish multi-role negative tests for private file access, attendance, and meeting links; add course-content version history and file upload progress if needed. Fees and payments are out of scope for this release.
4. Add environment variables to the appropriate Vercel environments, validate preview and production builds, configure final domain redirects, and deploy only after the migration is reviewed and CI/security checks pass.
5. Confirm approved staff/student/batch rosters and role assignments before creating real identities or importing personal data. Add monitoring, backups, privacy/retention controls, and a security review.

## Architecture

- `src/App.tsx` maps URL paths to lazy-loaded page components.
- `src/context/LmsContext.tsx` and `src/context/MockGlobalContext.tsx` retain legacy demo operations; these must not be treated as the live persistence layer.
- `src/lib/lmsLogic.ts` contains pure demo scoring, progress, enrollment, and approval helpers.
- `supabase/migrations/` is the source-controlled database migration history.
- `prisma/schema.prisma` remains a design artifact and is not connected to this Vite application.
