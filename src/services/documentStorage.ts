import { supabase } from '../lib/supabase';

/**
 * Soldier documents (exemption / service-conditions scans) are files, not data:
 * they go to the private `soldier-documents` bucket, one folder per login.
 * The JSON document only keeps the path, so a 10MB file is uploaded once
 * instead of travelling with every save of the soldier's constraints.
 */
const BUCKET = 'soldier-documents';
/** How long a download link stays valid. */
const SIGNED_URL_SECONDS = 60;

function client() {
  if (!supabase) throw new Error('אין חיבור לשרת — לא ניתן להעלות את המסמך.');
  return supabase;
}

/**
 * Keep the object key simple ASCII; the original name is kept in the document.
 * A Hebrew name (e.g. `אישור-רופא.pdf`) keeps its extension and gets `file`
 * as its base, because storage keys with raw Hebrew are rejected.
 */
function safeFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  const extension =
    dot > 0 ? name.slice(dot + 1).replace(/[^A-Za-z0-9]/g, '').slice(0, 8) : '';
  const base = name
    .slice(0, dot > 0 ? dot : name.length)
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 40);
  const cleaned = base || 'file';
  return extension ? `${cleaned}.${extension}` : cleaned;
}

function describeUploadError(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error ?? '');
  if (/row-level security|Unauthorized|permission/i.test(message)) {
    return 'אין הרשאה להעלות את המסמך. יש להתחבר מחדש ולנסות שוב.';
  }
  if (/exceeded the maximum allowed size/i.test(message)) {
    return 'הקובץ גדול מהמותר בשרת';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return 'אין חיבור לשרת — בדוק את האינטרנט ונסה שוב';
  }
  return message || 'העלאת המסמך נכשלה';
}

/**
 * Upload one file to the signed-in soldier's own folder and return the path to
 * store in `SoldierDocument.storagePath`. A soldier can only write his folder;
 * the admin may read every folder (RLS in `supabase/schema.sql`).
 */
export async function uploadSoldierDocument(
  documentId: string,
  file: Blob,
  mime: string,
  fileName: string,
): Promise<string> {
  const { data } = await client().auth.getUser();
  const userId = data.user?.id;
  if (!userId) throw new Error('החיבור לשרת פג. יש להתחבר מחדש.');

  const path = `${userId}/${documentId}-${safeFileName(fileName)}`;
  const { error } = await client()
    .storage.from(BUCKET)
    .upload(path, file, {
      contentType: mime || 'application/octet-stream',
      upsert: true,
    });
  if (error) throw new Error(describeUploadError(error));
  return path;
}

/** A short-lived download link for a stored document. */
export async function signedDocumentUrl(path: string): Promise<string> {
  const { data, error } = await client()
    .storage.from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) {
    throw new Error('לא ניתן לפתוח את המסמך כרגע');
  }
  return data.signedUrl;
}

/** Remove the file from storage. Kept for cleanup; detaching only drops the link. */
export async function deleteSoldierDocument(path: string): Promise<void> {
  await client().storage.from(BUCKET).remove([path]);
}
