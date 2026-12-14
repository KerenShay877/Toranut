import type { SoldierDocument } from '../types';
import { signedDocumentUrl } from '../services/documentStorage';
import { newId } from './utils';

/** Largest file the soldier may pick, before any compression. */
export const MAX_UPLOAD_MB = 10;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
/** Largest stored copy (base64 data URL) kept when there is no server. */
export const MAX_STORED_BYTES = 14 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_REQUEST = 3;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp'];

/** Stores the file elsewhere (the shared server bucket) and returns its path. */
export type DocumentUploader = (
  documentId: string,
  blob: Blob,
  mime: string,
  fileName: string,
) => Promise<string>;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('לא ניתן לקרוא את הקובץ'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('לא ניתן לקרוא את התמונה'));
    image.src = dataUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

/**
 * Photos from a phone are far too large to send as-is. Shrink them to a
 * readable JPEG before anything is stored. PDFs and other files are kept whole.
 */
async function prepareFile(file: File): Promise<Blob> {
  if (!IMAGE_TYPES.includes(file.type)) return file;

  const source = await readAsDataUrl(file);
  const image = await loadImage(source);
  const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return file;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  for (const quality of [0.8, 0.7, 0.6, 0.5, 0.4]) {
    const blob = await canvasToBlob(canvas, quality);
    if (blob && blob.size <= MAX_STORED_BYTES) return blob;
  }
  return (await canvasToBlob(canvas, 0.3)) ?? file;
}

/**
 * Turn a picked file into a stored document. With `upload` the file goes to the
 * shared storage bucket (server mode); without it, it is embedded as a base64
 * data URL in the browser copy (local mode).
 */
export async function fileToDocument(
  file: File,
  upload?: DocumentUploader,
): Promise<SoldierDocument> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`הקובץ גדול מדי — אפשר לצרף קובץ עד ${MAX_UPLOAD_MB}MB`);
  }

  const blob = await prepareFile(file);
  const mime = blob.type || file.type || 'application/octet-stream';
  const id = newId('doc');
  const base = {
    id,
    name: file.name || 'מסמך',
    mime,
    size: blob.size,
    uploadedAt: new Date().toISOString(),
  };

  if (upload) {
    const storagePath = await upload(id, blob, mime, file.name || 'document');
    return { ...base, storagePath };
  }

  const dataUrl = await readAsDataUrl(blob);
  if (dataUrl.length > MAX_STORED_BYTES) {
    throw new Error('הקובץ גדול מדי גם אחרי כיווץ — אפשר לצרף תמונה או PDF קטן יותר');
  }
  return { ...base, dataUrl };
}

export function documentSizeLabel(doc: SoldierDocument): string {
  if (doc.size < 1024) return `${doc.size} בתים`;
  if (doc.size < 1024 * 1024) return `${Math.round(doc.size / 1024)} KB`;
  return `${(doc.size / (1024 * 1024)).toFixed(1)} MB`;
}

/** Open a ready URL in a new tab. */
function openHref(href: string, name: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * Open the stored copy in a new tab (image or PDF). A stored document needs a
 * signed link first, which takes a moment: the tab is opened right away inside
 * the click (so phones do not treat it as a popup) and then pointed at the file.
 */
export function openDocument(doc: SoldierDocument): void {
  if (doc.dataUrl) {
    openHref(doc.dataUrl, doc.name);
    return;
  }
  if (!doc.storagePath) {
    window.alert('המסמך אינו זמין');
    return;
  }

  const placeholder = window.open('about:blank', '_blank');
  signedDocumentUrl(doc.storagePath)
    .then((href) => {
      if (placeholder && !placeholder.closed) {
        placeholder.opener = null;
        placeholder.location.replace(href);
      } else {
        openHref(href, doc.name);
      }
    })
    .catch(() => {
      placeholder?.close();
      window.alert('לא ניתן לפתוח את המסמך כרגע — בדוק את החיבור לאינטרנט ונסה שוב');
    });
}
