# Kanavugal Academy LMS

A React + TypeScript learning-management-system application for students, teachers, parents, and administrators. The repository is moving from its original single-browser demo to Supabase-backed authentication and PostgreSQL. **The live database schema and invite-only auth foundation now exist; the learning, exam, classroom, attendance, and finance screens are still being migrated from demo state and are not yet ready for real student data.**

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
- Live sign-in uses Supabase Auth email/password and loads the authenticated user's row from `public.profiles`; the role selector and browser-stored demo session are not used in live mode.
- The Supabase project is configured for invite/approved accounts: public signups are disabled, email confirmation is required, and the initial redirect points to the Vercel production alias.
- `supabase/migrations/202611240001_initial_lms.sql` defines profiles, branches, batches, courses/modules, enrollments/progress, questions with isolated answer keys, exams/submissions, announcements, live classes, fees, audit events, database role helpers, and row-level security policies.
- New Auth users receive a `PENDING` profile as a `STUDENT`; user metadata cannot set a role. Only an already-approved administrator can use the access-management RPC to assign non-admin roles. Because the admin console cannot bootstrap itself, the first owner identity must be invited once from Supabase Auth Dashboard to the explicitly approved owner address; the confirmed owner sign-in then runs a one-time bootstrap, only while no approved LMS admin exists.
- Production builds replace the demo fixture module with empty lists and do not ship demo account emails, passphrase, or seeded student records. Approved live users now get a role-aware navigation shell with database-backed courses/progress, course authoring with private course-file uploads, multi-question exams and server-side scoring, attendance, class scheduling, announcements, and academy setup. Fee and payment tabs are intentionally excluded from this release. Empty tables produce empty states rather than fake records.
- `/auth/accept`, `/auth/reset-password`, and `/auth/forgot-password` implement invite password setup and recovery. `/admin` provides a live-data setup checklist, invitation, account approval/role assignment, and student batch enrolment. The checklist is advisory and does not seed production records; academy data is added by an authorized admin only after it is confirmed. The `admin-invite-user` Supabase Edge Function verifies the caller's confirmed Auth session and approved ADMIN profile before using its server-only service key to invite; the key is never sent to Vercel/browser code.
- Attendance, grading queues, guardians, class links, learning data, and course files are protected by RLS and narrow security-definer RPCs. Migrations `202611240004`–`202611240010` add attendance/results, roster and guardian lookups, enrollment-scoped progress, mixed-question exams, scoped catalog reads, descriptive-answer review, and a private course-material bucket with module-scoped policies. These migrations were executed in the approved Supabase project; their local SQL files are retained for review and reproducibility.
- The email provider still needs verified SMTP configuration. There are no real test profiles, branches, courses, or exams yet, so full cross-role workflows still need end-to-end checks with synthetic test accounts.

## Commands

```sh
npm run dev        # Vite development server
npm run typecheck  # TypeScript validation
npm test           # pure LMS logic tests
npm run build      # production static build
npm run check      # typecheck + tests
```

## Remaining launch work

1. Wire all LMS reads/writes to the database; remove browser persistence as a source of authority and add integration tests for each role and RLS boundary.
2. Configure verified SMTP delivery; complete end-to-end invitation acceptance, password recovery, admin approvals, and enrolment tests with authorized synthetic accounts.
3. Finish multi-role negative tests for private file access, attendance, and meeting links; add course-content version history and file upload progress if needed. Fees and payments are out of scope for this release.
4. Add environment variables to the appropriate Vercel environments, validate preview and production builds, configure final domain redirects, and deploy only after the migration is reviewed and CI/security checks pass.
5. Confirm approved staff/student/batch rosters and role assignments before creating real identities or importing personal data. Add monitoring, backups, privacy/retention controls, and a security review.

## Architecture

- `src/App.tsx` maps URL paths to lazy-loaded page components.
- `src/context/LmsContext.tsx` and `src/context/MockGlobalContext.tsx` retain legacy demo operations; these must not be treated as the live persistence layer.
- `src/lib/lmsLogic.ts` contains pure demo scoring, progress, enrollment, and approval helpers.
- `supabase/migrations/` is the source-controlled database migration history.
- `prisma/schema.prisma` remains a design artifact and is not connected to this Vite application.
