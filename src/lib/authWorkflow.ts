export const INVITABLE_ROLES = ['STUDENT', 'TEACHER', 'PARENT'] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export interface InviteDraft {
  email: string;
  full_name: string;
  role: string;
  branch_id?: string;
  class_level?: string;
  academic_track?: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateInviteDraft(draft: InviteDraft): string | null {
  const email = normalizeEmail(draft.email);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  const name = draft.full_name.trim();
  if (!name || name.length > 120) return 'Enter a name of 1–120 characters.';
  if (!INVITABLE_ROLES.includes(draft.role as InvitableRole)) return 'Only student, teacher, and parent invitations are available.';
  if ((draft.class_level?.trim().length ?? 0) > 40) return 'Class must be 40 characters or fewer.';
  if ((draft.academic_track?.trim().length ?? 0) > 80) return 'Academic track must be 80 characters or fewer.';
  return null;
}

export function validatePasswordPair(password: string, confirmation: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters for your password.';
  if (password !== confirmation) return 'The passwords do not match.';
  return null;
}
