/** Browser-only demo session helpers. Do not treat these as production security; use server-side Supabase Auth before deployment. */

import { SESSION_KEY, save, clear } from './storage';

export interface Session {
  userId: string;
  email: string;
  role: string;
  issuedAt: string;
}

/** Shared passphrase for local seeded demo identities only. */
export const DEMO_PASSWORD = 'kanavugal2026';

export function verifyPassword(password: string): boolean {
  return password === DEMO_PASSWORD;
}

export function createSession(userId: string, email: string, role: string): Session {
  const session: Session = {
    userId,
    email,
    role,
    issuedAt: new Date().toISOString(),
  };
  save(SESSION_KEY, session);
  return session;
}

export function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const data = parsed?.data ?? parsed;
    if (!data?.userId || !data?.email || !data?.issuedAt) return null;
    const issuedAt = Date.parse(data.issuedAt);
    const twelveHours = 12 * 60 * 60 * 1000;
    if (!Number.isFinite(issuedAt) || issuedAt > Date.now() + 60_000 || Date.now() - issuedAt > twelveHours) {
      destroySession();
      return null;
    }
    return data as Session;
  } catch {
    return null;
  }
}

export function destroySession(): void {
  clear(SESSION_KEY);
}
