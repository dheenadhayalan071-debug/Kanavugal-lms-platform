# Kanavugal Academy LMS

A React + TypeScript learning-management-system prototype for academy students, teachers, parents, and administrators. It currently runs as a **single-browser demo**: seeded records and changes persist in that browser's `localStorage`. There is no API server, Postgres connection, Supabase project, or production-grade identity provider wired into this repository yet.

> **Do not deploy this build for real student, exam, or financial data.** Frontend route checks and the shared demo password are for usability/testing only. Browser storage, demo users, exam answer keys, and role data can be inspected or changed by the browser user. Production requires server-side authentication/authorization, an API, database migrations, and server-side grading.

## Run locally

Requirements: Node.js 22+ and npm.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:3000`). The SPA supports direct dashboard, course, classroom, and exam routes.

## Demo sign-in

All seeded identities use the shared passphrase `kanavugal2026`. Select the matching role and use one of these emails:

| Role | Email |
| --- | --- |
| Student | `kavin.rajan@kanavugal.academy` |
| Teacher | `ananya.velu@kanavugal.academy` |
| Parent | `rajan.parent@kanavugal.academy` |
| Admin | `ops@kanavugal.academy` |

This is not password storage or authentication suitable for production. Sign out to end the browser session. Demo records are versioned and persisted separately in local storage; browser storage can be reset with the app's error recovery or by clearing site data.

## Commands

```sh
npm run dev        # Vite development server
npm run typecheck  # TypeScript validation
npm test           # pure LMS logic tests
npm run build      # production static build
npm run check      # typecheck + tests
```

## Current architecture

- `src/main.tsx` mounts the Vite SPA with StrictMode and a top-level error boundary.
- `src/App.tsx` maps URL paths to lazy-loaded page components and enforces demo-session/role checks.
- `src/context/LmsContext.tsx` contains demo account, course, attendance, fee, exam, and progress state.
- `src/context/MockGlobalContext.tsx` contains academy-wide announcements, approvals, and guardian links.
- `src/lib/storage.ts` provides versioned local persistence; `src/lib/lmsLogic.ts` contains scoring, progress, enrollment, and approval helpers.
- `prisma/schema.prisma` is a **design artifact only**. It does not currently back the app and its model types still need to be reconciled with `src/types/prisma.ts` before a database is connected.

## Before a real deployment

1. Choose and configure a production identity provider (recommended: Supabase Auth) and enforce role checks on the server/API, not in React.
2. Provision Postgres, reconcile Prisma schema/types, create migrations, and replace browser-only storage with authenticated API calls.
3. Move exam questions and answer keys to server-side protected storage; score and persist submissions server-side, with audited teacher grading for descriptive responses.
4. Replace seeded personal/financial data, Zoom credentials, fake media paths, and simulated payment flows with valid, access-controlled records and storage.
5. Add backups, monitoring, privacy/retention controls, security review, and end-to-end tests against a staging backend.

There is intentionally no `.env`-based pseudo-configuration: adding database or Supabase variables without implementing their use would not make this app secure or connected.
