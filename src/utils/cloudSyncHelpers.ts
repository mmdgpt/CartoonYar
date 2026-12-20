export const BOOTSTRAP_ADMIN_EMAIL = 'mmdgptt@gmail.com';

const SAFE_DOC_ID_RE = /^[a-zA-Z0-9_-]+$/;

/**
 * Matches Firestore Security Rules helper:
 * request.auth.token.email.lower().replace('[^a-z0-9]', '_')
 */
export function emailToMemberDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
}

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function isFirebaseDocIdSafe(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && SAFE_DOC_ID_RE.test(id);
}

export function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  if (cleaned.length >= 1 && SAFE_DOC_ID_RE.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function truncateStr(val: unknown, maxLen: number): string {
  const str = typeof val === 'string' ? val : val == null ? '' : String(val);
  return str.length <= maxLen ? str : str.slice(0, maxLen);
}

export function clampNumber(val: unknown, min: number, max: number, fallback = 0): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * Recursively strips `undefined` object properties (which Firestore rejects)
 * while preserving `null`, primitives, arrays, and special objects (e.g. FieldValue).
 */
export function stripUndefinedForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    // Preserve Firestore FieldValue / Timestamp / Date class instances as-is
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      result[k] = stripUndefinedForFirestore(v);
    }
    return result as T;
  }
  return value;
}
