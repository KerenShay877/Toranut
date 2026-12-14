import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

/** Reads the `role` claim of a legacy JWT key, or null when it is not a JWT. */
function jwtRole(key: string): string | null {
  const parts = key.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64)) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

/**
 * A secret key bypasses every Row Level Security policy. It must never reach the
 * browser, so it is treated as "no server" and reported to the user instead of
 * being used.
 */
export const remoteKeyProblem: 'secret' | null =
  rawKey.startsWith('sb_secret_') || jwtRole(rawKey) === 'service_role'
    ? 'secret'
    : null;

/** True only when a public key is configured. Without it the app stays local. */
export const isRemoteEnabled = Boolean(url && rawKey) && remoteKeyProblem === null;

/** Null in local-only mode, so callers must check `isRemoteEnabled` first. */
export const supabase: SupabaseClient | null = isRemoteEnabled ? createClient(url, rawKey) : null;

/** Supabase Auth needs an email; the personal number becomes the local part. */
export const AUTH_EMAIL_DOMAIN = 'toranut.local';

/**
 * `s1234567` (admin) and `1234567` (soldier) are different accounts, so the
 * leading `s` is kept when it is there.
 */
export function emailForUsername(username: string): string {
  const clean = username.trim().replace(/\s+/g, '').toLowerCase();
  if (/^s\d+$/.test(clean)) return `${clean}@${AUTH_EMAIL_DOMAIN}`;
  return `${clean.replace(/\D/g, '')}@${AUTH_EMAIL_DOMAIN}`;
}
