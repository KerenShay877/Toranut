import type { SoldierRequest } from '../types';
import { shiftDate } from './dates';

export function emptyRequest(): SoldierRequest {
  return { text: '', documents: [], updatedAt: null };
}

/** Consecutive marked days that share the same reason. */
export interface ConstraintBlock {
  start: string;
  end: string;
  dates: string[];
  reason: string;
}

/**
 * Group marked days into runs. A run breaks on a missing day or on a
 * different reason, so "5 days, vacation abroad" stays one block.
 */
export function groupConstraintDays(
  days: Array<{ date: string; reason?: string }>,
): ConstraintBlock[] {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const blocks: ConstraintBlock[] = [];

  for (const day of sorted) {
    const reason = (day.reason ?? '').trim();
    const last = blocks[blocks.length - 1];
    if (last && shiftDate(last.end, 1) === day.date && last.reason === reason) {
      last.end = day.date;
      last.dates.push(day.date);
      continue;
    }
    blocks.push({ start: day.date, end: day.date, dates: [day.date], reason });
  }

  return blocks;
}

export function blockLength(block: ConstraintBlock): number {
  return block.dates.length;
}
