export function newId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatPoints(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Trim and collapse spaces so two identical names compare equal. */
export function normalizeSoldierName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}
