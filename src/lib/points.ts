import type { AppData, MonthSchedule } from '../types';
import { round2 } from './utils';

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
      round2((map.get(assignment.soldierId) ?? 0) + duty.pointWeight),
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
