import type { AppData, Assignment } from '../types';
import { GUARD_DUTY_ID } from '../constants';
import { buildDutySlots } from './slots';

/**
 * Separate scheduler for הגנ"ש (settlement defense).
 *
 * הגנ"ש is not part of the regular fairness run in `scheduler.ts`: its blocks are
 * longer, its criteria are different, and the admin defines who may take it
 * outside of the monthly requirements flow. The rules for it have not been
 * supplied yet, so this function currently returns no assignments and the
 * schedule keeps whatever הגנ"ש assignments were placed manually.
 *
 * When the criteria are defined, implement them here. The regular scheduler and
 * the schedule board already call this function, so no other file has to change.
 */
export function generateGuardAssignments(_data: AppData, _month: string): Assignment[] {
  return [];
}

/** Number of הגנ"ש slots the month asks for, used for the UI hint. */
export function guardSlotCount(data: AppData, month: string): number {
  return buildDutySlots(data, month).filter((slot) => slot.dutyTypeId === GUARD_DUTY_ID)
    .length;
}
