import type { AppData, Assignment, DutyType, MonthSchedule } from '../types';
import { GUARD_DUTY_ID } from '../constants';
import { eachDate, isWeekendDate } from './dates';
import { round2 } from './utils';

/** Weekend (Friday / Saturday) duties are worth 1.5× their base weight. */
export const WEEKEND_POINT_MULTIPLIER = 1.5;

/** True when any day of the assignment is a weekend, excluding הגנ"ש. */
export function isWeekendDuty(
  duty: DutyType,
  start: string,
  end?: string,
): boolean {
  if (duty.id === GUARD_DUTY_ID) return false;
  return eachDate(start, end ?? start).some((date) => isWeekendDate(date));
}

/** Points for one duty shift, including the weekend multiplier. */
export function getDutyPoints(
  duty: DutyType,
  start: string,
  end?: string,
): number {
  const multiplier = isWeekendDuty(duty, start, end) ? WEEKEND_POINT_MULTIPLIER : 1;
  return round2(duty.pointWeight * multiplier);
}

/** Points a specific assignment awards, including the weekend multiplier. */
export function getAssignmentPoints(assignment: Assignment, duty: DutyType): number {
  return getDutyPoints(duty, assignment.date, assignment.endDate ?? assignment.date);
}

/** Points earned inside one month, per soldier (a block counts once). */
export function getMonthPoints(
  schedule: MonthSchedule | undefined,
  data: AppData,
): Map<string, number> {
  const map = new Map<string, number>();
  if (!schedule) return map;
  for (const assignment of schedule.assignments) {
    if (!assignment.soldierId) continue;
    const duty = data.dutyTypes.find((item) => item.id === assignment.dutyTypeId);
    if (!duty) continue;
    map.set(
      assignment.soldierId,
      round2((map.get(assignment.soldierId) ?? 0) + getAssignmentPoints(assignment, duty)),
    );
  }
  return map;
}

/** Number of assignments (slots) each soldier holds in one month. */
export function getMonthDutyCounts(
  schedule: MonthSchedule | undefined,
): Map<string, number> {
  const map = new Map<string, number>();
  if (!schedule) return map;
  for (const assignment of schedule.assignments) {
    if (!assignment.soldierId) continue;
    map.set(assignment.soldierId, (map.get(assignment.soldierId) ?? 0) + 1);
  }
  return map;
}

/**
 * Adds a month's points to the soldiers' cumulative balance and keeps a
 * snapshot on the schedule so the action can be undone without guessing.
 * Pointless on an already committed month or on a month with no schedule.
 */
export function commitMonthPoints(data: AppData, month: string): AppData {
  const schedule = data.schedules[month];
  if (!schedule || schedule.committed) return data;

  const snapshot: Record<string, number> = {};
  for (const [soldierId, points] of getMonthPoints(schedule, data)) {
    snapshot[soldierId] = points;
  }

  return {
    ...data,
    soldiers: data.soldiers.map((soldier) =>
      snapshot[soldier.id]
        ? { ...soldier, points: round2(soldier.points + snapshot[soldier.id]!) }
        : soldier,
    ),
    schedules: {
      ...data.schedules,
      [month]: {
        ...schedule,
        committed: true,
        committedAt: new Date().toISOString(),
        committedPoints: snapshot,
      },
    },
  };
}

/** Takes back exactly what `commitMonthPoints` added for that month. */
export function uncommitMonthPoints(data: AppData, month: string): AppData {
  const schedule = data.schedules[month];
  if (!schedule || !schedule.committed) return data;

  const snapshot = schedule.committedPoints;
  return {
    ...data,
    soldiers: data.soldiers.map((soldier) =>
      snapshot[soldier.id]
        ? { ...soldier, points: round2(soldier.points - snapshot[soldier.id]!) }
        : soldier,
    ),
    schedules: {
      ...data.schedules,
      [month]: {
        ...schedule,
        committed: false,
        committedAt: null,
        committedPoints: {},
      },
    },
  };
}

/** One approved month, as listed in the points history. */
export interface CommittedMonth {
  month: string;
  duties: number;
  points: number;
  committedAt: string | null;
}

/** Every approved month, newest first. */
export function getCommittedMonths(data: AppData): CommittedMonth[] {
  return Object.values(data.schedules)
    .filter((schedule) => schedule.committed)
    .map((schedule) => ({
      month: schedule.month,
      duties: schedule.assignments.filter((assignment) => assignment.soldierId).length,
      points: round2(
        Object.values(schedule.committedPoints).reduce((sum, value) => sum + value, 0),
      ),
      committedAt: schedule.committedAt,
    }))
    .sort((a, b) => b.month.localeCompare(a.month));
}
