import type { AppData, Assignment, DutyRequirement, Soldier } from '../types';
import { daysBetween, eachDate, todayKey } from './dates';

export interface DutySlot {
  requirementId: string;
  dutyTypeId: string;
  /** First day of the slot (the requirement date for daily duties). */
  start: string;
  /** Last day of the slot, inclusive. */
  end: string;
  startTime: string;
  endTime: string;
}

/**
 * Turns the admin's monthly requirements into schedulable slots.
 *
 * - A `daily` requirement creates one slot per day in its range, `quota` times.
 * - A `block` requirement creates a single slot for its whole range, `quota`
 *   times. The range may start before the month (a block already running).
 *
 * Only requirements listed for the given month are used; this list is the one
 * and only source of what has to be staffed.
 */
export function buildSlotsForRequirement(requirement: DutyRequirement): DutySlot[] {
  const quota = Math.max(0, Math.floor(requirement.quota));
  if (quota === 0) return [];

  const slots: DutySlot[] = [];
  const dates =
    requirement.mode === 'block'
      ? [{ start: requirement.startDate, end: requirement.endDate }]
      : eachDate(requirement.startDate, requirement.endDate).map((date) => ({
          start: date,
          end: date,
        }));

  for (const { start, end } of dates) {
    for (let index = 0; index < quota; index += 1) {
      slots.push({
        requirementId: requirement.id,
        dutyTypeId: requirement.dutyTypeId,
        start,
        end,
        startTime: requirement.startTime,
        endTime: requirement.endTime,
      });
    }
  }

  return slots;
}

export function buildDutySlots(data: AppData, month: string): DutySlot[] {
  const activeDuties = new Map(
    data.dutyTypes.filter((duty) => duty.isActive).map((duty) => [duty.id, duty]),
  );
  const dutyOrder = new Map(data.dutyTypes.map((duty, index) => [duty.id, index]));

  const slots: DutySlot[] = [];
  const requirements = data.requirements.filter(
    (requirement) => requirement.month === month && activeDuties.has(requirement.dutyTypeId),
  );

  for (const requirement of requirements) {
    slots.push(...buildSlotsForRequirement(requirement));
  }

  return slots.sort(
    (a, b) =>
      a.start.localeCompare(b.start) ||
      b.end.localeCompare(a.end) ||
      (dutyOrder.get(a.dutyTypeId) ?? 0) - (dutyOrder.get(b.dutyTypeId) ?? 0) ||
      a.requirementId.localeCompare(b.requirementId),
  );
}

/** Number of slots a month's requirements produce, without building them all. */
export function countSlots(data: AppData, month: string): number {
  return buildDutySlots(data, month).length;
}

export function assignmentEnd(assignment: Assignment): string {
  return assignment.endDate ?? assignment.date;
}

export function assignmentLength(assignment: Assignment): number {
  if (!assignment.endDate || assignment.endDate === assignment.date) return 1;
  return daysBetween(assignment.date, assignment.endDate) + 1;
}

export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

/** True while the soldier's grace period (first month) has not ended. */
export function isInGrace(soldier: Soldier, today = todayKey()): boolean {
  return Boolean(soldier.graceUntil && soldier.graceUntil >= today);
}

/** Grace status relative to a specific shift start, used by the scheduler. */
export function isGraceForStart(soldier: Soldier, start: string): boolean {
  return Boolean(soldier.graceUntil && start <= soldier.graceUntil);
}
