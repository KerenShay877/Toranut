import type { SoldierDocument } from '../types';
import { newId } from './utils';

/** Largest file the soldier may pick, before any compression. */
export const MAX_UPLOAD_MB = 10;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
/** Largest stored copy (base64 data URL) kept per document. */
export const MAX_STORED_BYTES = 14 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_REQUEST = 3;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('לא ניתן לקרוא את הקובץ'));
    reader.readAsDataURL(file);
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

/**
 * Photos from a phone are far too large for localStorage. Shrink them to a
 * readable JPEG before anything is stored.
 */
async function compressImage(file: File): Promise<string> {
  const source = await readAsDataUrl(file);
  const image = await loadImage(source);
  const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return source;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  for (const quality of [0.8, 0.7, 0.6, 0.5, 0.4]) {
    const encoded = canvas.toDataURL('image/jpeg', quality);
    if (encoded.length <= MAX_STORED_BYTES) return encoded;
  }
  return canvas.toDataURL('image/jpeg', 0.3);
}

/** Turn a picked file into a stored document. */
export async function fileToDocument(file: File): Promise<SoldierDocument> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`הקובץ גדול מדי — אפשר לצרף קובץ עד ${MAX_UPLOAD_MB}MB`);
  }

  const dataUrl = IMAGE_TYPES.includes(file.type)
    ? await compressImage(file)
    : await readAsDataUrl(file);

  if (dataUrl.length > MAX_STORED_BYTES) {
    throw new Error('הקובץ גדול מדי גם אחרי כיווץ — אפשר לצרף תמונה או PDF קטן יותר');
  }

  return {
    id: newId('doc'),
    name: file.name || 'מסמך',
    mime: file.type || 'application/octet-stream',
    size: file.size,
    uploadedAt: new Date().toISOString(),
    dataUrl,
  };
}

export function documentSizeLabel(doc: SoldierDocument): string {
  if (doc.size < 1024) return `${doc.size} בתים`;
  if (doc.size < 1024 * 1024) return `${Math.round(doc.size / 1024)} KB`;
  return `${(doc.size / (1024 * 1024)).toFixed(1)} MB`;
}

/** Open the stored copy in a new tab (image or PDF). */
export function openDocument(doc: SoldierDocument): void {
  const link = document.createElement('a');
  link.href = doc.dataUrl;
  link.target = '_blank';
  link.rel = 'noopener';
  link.download = doc.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
