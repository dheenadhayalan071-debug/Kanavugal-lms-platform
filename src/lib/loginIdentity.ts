import { Role } from '../types/prisma';

export const INTERNAL_LOGIN_DOMAIN = 'accounts.kanavugal.invalid';
export const LOCAL_ACCOUNT_ROLES = [Role.STUDENT, Role.TEACHER, Role.PARENT] as const;
export type LocalAccountRole = (typeof LOCAL_ACCOUNT_ROLES)[number];

/** Keep legacy email sign-in working; local usernames map to a non-deliverable Auth identity. */
export function loginIdToAuthEmail(loginId: string): string {
  const normalized = loginId.trim().toLowerCase();
  return normalized.includes('@') ? normalized : `${normalized}@${INTERNAL_LOGIN_DOMAIN}`;
}

export function validateLocalAccountDraft(input: {
  full_name: string;
  role: string;
  password: string;
  confirm_password: string;
  phone?: string;
  class_level?: string;
  academic_track?: string;
}): string | null {
  const name = input.full_name.trim();
  if (!name || name.length > 120) return 'Enter a name of 1–120 characters.';
  if (!LOCAL_ACCOUNT_ROLES.includes(input.role as LocalAccountRole)) return 'Choose Student, Teacher or Parent.';
  if (input.password.length < 8 || input.password.length > 72) return 'Use a password between 8 and 72 characters.';
  if (input.password !== input.confirm_password) return 'The passwords do not match.';
  if ((input.phone?.trim().length ?? 0) > 32) return 'Phone number must be 32 characters or fewer.';
  if ((input.class_level?.trim().length ?? 0) > 40) return 'Class must be 40 characters or fewer.';
  if ((input.academic_track?.trim().length ?? 0) > 80) return 'Academic track must be 80 characters or fewer.';
  return null;
}

export function validateAdminPasswordReset(password: string, confirmation: string): string | null {
  if (password.length < 8 || password.length > 72) return 'Use a password between 8 and 72 characters.';
  if (password !== confirmation) return 'The passwords do not match.';
  return null;
}
