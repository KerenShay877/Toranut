import { DATA_VERSION } from '../constants';
import { emailForUsername, isRemoteEnabled, supabase } from '../lib/supabase';
import type {
  AppData,
  MonthlyConstraint,
  SoldierAccount,
  SoldierRequest,
  SoldierSubmission,
} from '../types';
import {
  applySeededConstraints,
  mergeSubmissions,
  normalizeData,
  normalizeSubmission,
  stripAdminScheduleMarks,
  stripForSharedState,
} from './storageService';
import type { ConstraintSeedViewer } from './storageService';

/** Who is signed in on the shared server, according to `profiles`. */
export interface RemoteSession {
  userId: string;
  role: 'admin' | 'soldier';
  personalNumber: string;
  soldierId: string | null;
}

export const REMOTE_UNAVAILABLE = 'אין חיבור לשרת כרגע. הנתונים נשמרים בדפדפן הזה בלבד.';

function client() {
  if (!supabase) throw new Error(REMOTE_UNAVAILABLE);
  return supabase;
}

/** Short Hebrew message for a Supabase error. */
function describeError(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error ?? '');
  if (/Invalid login credentials/i.test(message)) return 'מספר אישי או סיסמה שגויים';
  if (/Email not confirmed/i.test(message)) return 'החשבון עדיין לא אושר בשרת';
  if (/duplicate key|already registered/i.test(message)) return 'המספר האישי הזה כבר רשום במערכת';
  if (/row-level security|permission denied/i.test(message)) {
    return 'השרת דחה את השמירה בגלל הרשאות. פנה למנהל המערכת (נדרשת הרצה חוזרת של supabase/schema.sql).';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) return REMOTE_UNAVAILABLE;
  return message || 'שגיאה לא צפויה בחיבור לשרת';
}

async function profileFor(userId: string): Promise<RemoteSession | null> {
  const { data, error } = await client()
    .from('profiles')
    .select('role, soldier_id, personal_number')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(describeError(error));
  if (!data) return null;
  const row = data as { role?: string; soldier_id?: string | null; personal_number?: string | null };
  return {
    userId,
    role: row.role === 'admin' ? 'admin' : 'soldier',
    personalNumber: (row.personal_number ?? '').replace(/^s/, ''),
    soldierId: row.soldier_id ?? null,
  };
}

export async function signInRemote(username: string, password: string): Promise<RemoteSession> {
  const auth = client().auth;
  const { data, error } = await auth.signInWithPassword({
    email: emailForUsername(username),
    password,
  });
  if (error) throw new Error(describeError(error));
  if (!data.user) throw new Error('מספר אישי או סיסמה שגויים');
  const profile = await profileFor(data.user.id);
  if (!profile) {
    await auth.signOut();
    throw new Error(
      'למשתמש הזה אין פרופיל במסד. יש להריץ שוב את supabase/schema.sql (הוא משלים פרופילים חסרים).',
    );
  }
  return profile;
}

/** The session that survived a page reload, or null when nobody is signed in. */
export async function currentRemoteSession(): Promise<RemoteSession | null> {
  if (!isRemoteEnabled) return null;
  const { data } = await client().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return null;
  return profileFor(userId);
}

export async function signOutRemote(): Promise<void> {
  if (!isRemoteEnabled) return;
  await client().auth.signOut();
}

export interface RemoteLoadResult {
  data: AppData;
  /** True when an older stored document was upgraded and should be written back. */
  migrated: boolean;
}

/** The shared document, with every soldier's own submission merged in. */
export async function loadRemoteData(
  viewer?: ConstraintSeedViewer | null,
): Promise<RemoteLoadResult> {
  const { data, error } = await client()
    .from('app_state')
    .select('data')
    .eq('id', 'main')
    .maybeSingle();
  if (error) throw new Error(describeError(error));

  const document = (data as { data?: unknown } | null)?.data;
  const rawVersion =
    document && typeof document === 'object' && 'version' in document
      ? Number((document as { version?: unknown }).version)
      : 0;
  const base = document && Object.keys(document).length > 0 ? normalizeData(document) : normalizeData({});
  const submissions = await loadSubmissions();
  const merged = mergeSubmissions(base, submissions);
  return {
    data: applySeededConstraints(merged, submissions, viewer ?? null),
    migrated: rawVersion > 0 && rawVersion < DATA_VERSION,
  };
}

export async function loadSubmissions(): Promise<SoldierSubmission[]> {
  const { data, error } = await client()
    .from('soldier_submissions')
    .select('soldier_id, constraints, exemption_request, service_request, updated_at');
  if (error) throw new Error(describeError(error));
  const rows = (data ?? []) as Array<{
    soldier_id: string | null;
    constraints: unknown;
    exemption_request: unknown;
    service_request: unknown;
    updated_at?: string | null;
  }>;
  return rows
    .map((row) =>
      row.soldier_id
        ? normalizeSubmission({
            soldierId: row.soldier_id,
            constraints: row.constraints,
            exemptionRequest: row.exemption_request,
            serviceRequest: row.service_request,
            updatedAt: row.updated_at,
          })
        : null,
    )
    .filter((item): item is SoldierSubmission => item !== null);
}

/** Admin only by RLS: writes the shared document. */
export async function saveRemoteDocument(data: AppData): Promise<void> {
  const payload = stripForSharedState(data);
  const { error } = await client()
    .from('app_state')
    .upsert({ id: 'main', data: payload, updated_at: new Date().toISOString() }, {
      onConflict: 'id',
    });
  if (error) throw new Error(describeError(error));
}

/**
 * Public read-only snapshot for a guest who is not signed in: the shared
 * document without personal numbers or any soldier-owned submission. The
 * `guest_state` SQL function builds this projection on the server.
 */
export async function loadGuestData(): Promise<AppData> {
  const { data, error } = await client().rpc('guest_state');
  if (error) throw new Error(describeError(error));
  return stripAdminScheduleMarks(normalizeData(data ?? {}));
}

/** Writes the signed-in soldier's own row. RLS makes any other row impossible. */
export async function saveRemoteSubmission(
  soldierId: string,
  constraints: MonthlyConstraint[],
  exemptionRequest: SoldierRequest,
  serviceRequest: SoldierRequest,
): Promise<void> {
  const auth = client().auth;
  const { data } = await auth.getUser();
  const userId = data.user?.id;
  if (!userId) throw new Error('החיבור לשרת פג. יש להתחבר מחדש.');
  const payload = {
    user_id: userId,
    soldier_id: soldierId,
    constraints,
    exemption_request: exemptionRequest,
    service_request: serviceRequest,
    updated_at: new Date().toISOString(),
  };
  const { error } = await client()
    .from('soldier_submissions')
    .upsert(payload, { onConflict: 'user_id' });
  if (error) throw new Error(describeError(error));
}

/**
 * A login is linked to a roster row by `soldier_id`. When only the personal
 * number is stored (rows created before linking, or without table privileges
 * for the service role), match on the personal number as a fallback.
 */
export function accountForSoldier(
  soldier: { id: string; personalNumber: string },
  accounts: SoldierAccount[],
): SoldierAccount | null {
  return (
    accounts.find((account) => account.soldierId === soldier.id) ??
    accounts.find(
      (account) => !account.soldierId && account.personalNumber === soldier.personalNumber,
    ) ??
    null
  );
}

/** Logins that belong to soldiers (the admin's own login is not a roster row). */
export async function listAccounts(): Promise<SoldierAccount[]> {  const { data, error } = await client()
    .from('profiles')
    .select('user_id, soldier_id, personal_number, role')
    .eq('role', 'soldier');
  if (error) throw new Error(describeError(error));
  return ((data ?? []) as Array<{
    user_id: string;
    soldier_id: string | null;
    personal_number: string | null;
  }>).map((row) => ({
    userId: row.user_id,
    soldierId: row.soldier_id,
    personalNumber: (row.personal_number ?? '').replace(/^s/, ''),
  }));
}

async function invokeAccount(body: Record<string, unknown>): Promise<void> {
  const { data, error } = await client().functions.invoke('soldier-account', { body });
  if (error) {
    // A missing function is the most likely failure, and it is a deploy step,
    // not a bug the admin can fix from the app.
    let detail: string | null = null;
    const context = (error as { context?: { json?: () => Promise<unknown> } }).context;
    if (context?.json) {
      try {
        const parsed = (await context.json()) as { error?: unknown } | null;
        if (parsed && typeof parsed.error === 'string') detail = parsed.error;
      } catch {
        /* No JSON body: keep the generic message below. */
      }
    }
    if (detail) throw new Error(detail);
    throw new Error(
      'יצירת חשבונות דורשת פריסה חד־פעמית של הפונקציה soldier-account ‏(ראו DEPLOY.md).',
    );
  }
  const result = data as { error?: string } | null;
  if (result?.error) throw new Error(result.error);
}

export async function createRemoteAccount(
  soldierId: string,
  personalNumber: string,
  password: string,
): Promise<void> {
  await invokeAccount({ action: 'create', soldierId, personalNumber, password });
}

export async function resetRemoteAccount(userId: string, password: string): Promise<void> {
  await invokeAccount({ action: 'reset', userId, password });
}

export async function deleteRemoteAccount(userId: string): Promise<void> {
  await invokeAccount({ action: 'delete', userId });
}

/**
 * Changing a password on the server: the current password is checked by signing
 * in again, then Supabase Auth updates the hash. The app never stores it.
 */
export async function changeRemotePassword(
  username: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const auth = client().auth;
  const { error: checkError } = await auth.signInWithPassword({
    email: emailForUsername(username),
    password: currentPassword,
  });
  if (checkError) throw new Error('הסיסמה הנוכחית שגויה');
  const { error } = await auth.updateUser({ password: newPassword });
  if (error) throw new Error(describeError(error));
}
