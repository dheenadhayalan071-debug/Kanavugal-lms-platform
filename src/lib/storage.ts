/**
 * Unified localStorage persistence with versioning + validation.
 * Single source of truth for all LMS state (replaces ad-hoc JSON.parse in contexts).
 */

export const STORAGE_VERSION = 3;
export const LMS_STORAGE_KEY = 'kanavugal_lms_v3';
export const GLOBAL_STORAGE_KEY = 'kanavugal_global_v3';
export const SESSION_KEY = 'kanavugal_session_v3';
export const CBT_DRAFT_KEY = 'kanavugal_cbt_draft_v3';

interface VersionedPayload<T> {
  version: number;
  savedAt: string;
  data: T;
}

export function load<T>(key: string, fallback: T, validate?: (v: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as VersionedPayload<T> | T;
    // Support legacy unversioned payloads
    if (parsed && typeof parsed === 'object' && 'data' in (parsed as VersionedPayload<T>) && 'version' in (parsed as VersionedPayload<T>)) {
      const vp = parsed as VersionedPayload<T>;
      if (vp.version !== STORAGE_VERSION) return fallback; // stale version -> reseed
      if (validate && !validate(vp.data)) return fallback;
      return vp.data;
    }
    // Legacy shape: return fallback to force reseed with new versioning
    return fallback;
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, data: T): void {
  try {
    const payload: VersionedPayload<T> = {
      version: STORAGE_VERSION,
      savedAt: new Date().toISOString(),
      data,
    };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // quota exceeded / private mode — ignore silently, app still works in-memory
  }
}

export function clear(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function isArrayOfObjects(v: unknown): boolean {
  return Array.isArray(v);
}

export function formatDateTime(d = new Date()): string {
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDate(d = new Date()): string {
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
