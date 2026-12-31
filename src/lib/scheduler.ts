import type { AppData, Assignment, DutyType, Soldier } from '../types';
import { daysBetween, eachDate, isWeekendDate, shiftDate, weekdayOf } from './dates';
import { getDutyPoints, isWeekendDuty } from './points';
import { getConstraintDates, isExemptFromDuty } from './rules';
import { assignmentEnd, buildDutySlots, isGraceForStart, rangesOverlap } from './slots';
import { newId, round2 } from './utils';

const REPEAT_DUTY_PENALTY = 1.25;

export const NO_CANDIDATE_REASON = 'אין חיילים זמינים ללא פטור/אילוץ';
export const GRACE_ASSIGNMENT_NOTE = 'שובץ חייל חדש מתקופת החסד — לא נמצאה חלופה';

interface SoldierRange {
  start: string;
  end: string;
  dutyTypeId: string;
}

/**
 * Greedy fairness scheduler for the regular duties, driven by the admin's
 * monthly requirements. הגנ"ש is handled by `guardScheduler.ts` instead, so its
 * slots are ignored here.
 *
 * Hard rules (never violated):
 *  - active soldiers only
 *  - no constraint on any day of the slot
 *  - no blocking exemption for the duty
 *  - no overlapping assignment (same day or overlapping block), including
 *    assignments in neighbouring months' schedules
 *  - no consecutive assignments (configurable) and a full rest day after a
 *    night / rest-requiring duty
 *
 * A soldier may appear more than once in the same month as long as every
 * assignment still satisfies all hard rules, including the rest gap.
 *
 * `hasValidRange` is intentionally not checked here while range statuses are
 * not maintained in the system; weapon duties choose randomly among the
 * eligible soldiers instead. The admin can swap manually if needed.
 *
 * New soldiers (still in their grace period) are only used when no regular
 * soldier can take the slot. They are then marked with a note.
 *
 * Soft rules (tie-breakers):
 *  - lowest points (historical + points accumulated in this run)
 *  - avoid repeating the same duty type
 *  - on weekends, prefer soldiers whose last weekend duty was farthest away;
 *    soldiers with no recorded weekend come first, and recent weekends last
 */
export function generateAssignments(data: AppData, month: string): Assignment[] {
  const slots = buildDutySlots(data, month);
  const soldiers = data.soldiers.filter((soldier) => soldier.isActive);
  const dutyById = new Map(data.dutyTypes.map((duty) => [duty.id, duty]));
  const rangesBySoldier = new Map<string, SoldierRange[]>();
  const monthlyPoints = new Map<string, number>();
  const dutyCounts = new Map<string, number>();
  const weekendWeeksBySoldier = new Map<string, Set<string>>();
  const result: Assignment[] = [];

  /** Sunday date of the week containing a Friday/Saturday duty. */
  const weekendWeekStarts = (start: string, end: string): string[] =>
    eachDate(start, end)
      .filter((date) => isWeekendDate(date))
      .map((date) => shiftDate(date, -weekdayOf(date)));

  const recordWeekendWeeks = (soldierId: string, weekStarts: string[]) => {
    if (weekStarts.length === 0) return;
    const existing = weekendWeeksBySoldier.get(soldierId) ?? new Set<string>();
    for (const weekStart of weekStarts) existing.add(weekStart);
    weekendWeeksBySoldier.set(soldierId, existing);
  };

  const weekendGapWeeks = (soldierId: string, weekStarts: string[]): number => {
    const existing = weekendWeeksBySoldier.get(soldierId);
    if (!existing || existing.size === 0) return Number.POSITIVE_INFINITY;
    let nearest = Number.POSITIVE_INFINITY;
    for (const existingWeek of existing) {
      for (const weekStart of weekStarts) {
        nearest = Math.min(nearest, Math.abs(daysBetween(existingWeek, weekStart)) / 7);
      }
    }
    return nearest;
  };

  // Assignments from other months are real commitments too: a guard block that
  // started last month must block the soldier in this one.
  for (const [otherMonth, schedule] of Object.entries(data.schedules)) {
    if (otherMonth === month) continue;
    for (const assignment of schedule.assignments) {
      if (!assignment.soldierId) continue;
      const end = assignmentEnd(assignment);
      const ranges = rangesBySoldier.get(assignment.soldierId) ?? [];
      ranges.push({
        start: assignment.date,
        end,
        dutyTypeId: assignment.dutyTypeId,
      });
      rangesBySoldier.set(assignment.soldierId, ranges);
      const duty = dutyById.get(assignment.dutyTypeId);
      if (duty && isWeekendDuty(duty, assignment.date, end)) {
        recordWeekendWeeks(assignment.soldierId, weekendWeekStarts(assignment.date, end));
      }
    }
  }

  const fits = (soldier: Soldier, start: string, end: string, duty: DutyType): boolean => {
    if (isExemptFromDuty(soldier, duty)) return false;
    if (getConstraintDates(data.constraints, soldier.id, start, end).length > 0) return false;

    const existing = rangesBySoldier.get(soldier.id) ?? [];

    if (existing.some((range) => rangesOverlap(range.start, range.end, start, end))) {
      return false;
    }

    const adjacentBefore = existing.filter((range) => shiftDate(range.end, 1) === start);
    const adjacentAfter = existing.filter((range) => shiftDate(end, 1) === range.start);

    if (
      data.settings.enforceNoConsecutiveDays &&
      (adjacentBefore.length > 0 || adjacentAfter.length > 0)
    ) {
      return false;
    }

    // A night / rest-requiring duty blocks the day it ends (the rest day).
    const previousWasNight = adjacentBefore.some(
      (range) => dutyById.get(range.dutyTypeId)?.isNightOrMultiDay,
    );
    if (previousWasNight) return false;
    if (duty.isNightOrMultiDay && adjacentAfter.length > 0) return false;

    return true;
  };

  const scoreFor = (soldier: Soldier, duty: DutyType): number => {
    const base = soldier.points + (monthlyPoints.get(soldier.id) ?? 0);
    const repeats = dutyCounts.get(`${soldier.id}|${duty.id}`) ?? 0;
    return base + repeats * REPEAT_DUTY_PENALTY;
  };

  const pickBest = (
    pool: Soldier[],
    duty: DutyType,
    weekendWeekStartsForSlot: string[],
  ): Soldier | null => {
    if (pool.length === 0) return null;
    if (duty.requiresValidRange) {
      // Range statuses are not maintained yet, so do not treat them as a
      // preference either: pick any eligible soldier at random.
      return pool[Math.floor(Math.random() * pool.length)]!;
    }
    const isWeekendSlot = weekendWeekStartsForSlot.length > 0;
    return pool
      .map((soldier) => ({
        soldier,
        score: scoreFor(soldier, duty),
        weekendGap: isWeekendSlot
          ? weekendGapWeeks(soldier.id, weekendWeekStartsForSlot)
          : 0,
      }))
      .sort((a, b) => {
        if (isWeekendSlot && a.weekendGap !== b.weekendGap) {
          // Farthest weekend goes first; soldiers with no weekend yet are the
          // farthest possible, and the most recent weekend goes last.
          if (a.weekendGap === Number.POSITIVE_INFINITY) return -1;
          if (b.weekendGap === Number.POSITIVE_INFINITY) return 1;
          return b.weekendGap - a.weekendGap;
        }
        return (
          a.score - b.score ||
          a.soldier.fullName.localeCompare(b.soldier.fullName, 'he')
        );
      })[0]!.soldier;
  };

  for (const slot of slots) {
    const duty = dutyById.get(slot.dutyTypeId);
    if (!duty) continue;

    const regular = soldiers.filter(
      (soldier) =>
        !isGraceForStart(soldier, slot.start) && fits(soldier, slot.start, slot.end, duty),
    );
    const grace = soldiers.filter(
      (soldier) =>
        isGraceForStart(soldier, slot.start) && fits(soldier, slot.start, slot.end, duty),
    );

    const weekendWeekStartsForSlot = isWeekendDuty(duty, slot.start, slot.end)
      ? weekendWeekStarts(slot.start, slot.end)
      : [];
    const usedGrace = regular.length === 0;
    const chosen = pickBest(usedGrace ? grace : regular, duty, weekendWeekStartsForSlot);

    if (!chosen) {
      result.push({
        id: newId('assignment'),
        month,
        requirementId: slot.requirementId,
        date: slot.start,
        endDate: slot.end !== slot.start ? slot.end : undefined,
        startTime: slot.startTime,
        endTime: slot.endTime,
        dutyTypeId: duty.id,
        soldierId: null,
        isManualOverride: false,
        note: NO_CANDIDATE_REASON,
      });
      continue;
    }

    const assignment: Assignment = {
      id: newId('assignment'),
      month,
      requirementId: slot.requirementId,
      date: slot.start,
      endDate: slot.end !== slot.start ? slot.end : undefined,
      startTime: slot.startTime,
      endTime: slot.endTime,
      dutyTypeId: duty.id,
      soldierId: chosen.id,
      isManualOverride: false,
      note: usedGrace ? GRACE_ASSIGNMENT_NOTE : undefined,
    };
    result.push(assignment);

    const ranges = rangesBySoldier.get(chosen.id) ?? [];
    ranges.push({ start: slot.start, end: slot.end, dutyTypeId: slot.dutyTypeId });
    rangesBySoldier.set(chosen.id, ranges);
    recordWeekendWeeks(chosen.id, weekendWeekStartsForSlot);

    monthlyPoints.set(
      chosen.id,
      round2(
        (monthlyPoints.get(chosen.id) ?? 0) + getDutyPoints(duty, slot.start, slot.end),
      ),
    );
    const key = `${chosen.id}|${duty.id}`;
    dutyCounts.set(key, (dutyCounts.get(key) ?? 0) + 1);
  }

  return result;
}
