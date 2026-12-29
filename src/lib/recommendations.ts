import type { AppData, Assignment, DutyType, MonthSchedule, Soldier } from '../types';
import { assignmentEnd, isGraceForStart } from './slots';
import { getAssignmentWarnings } from './rules';
import type { AssignmentWarning } from './rules';
import { round2 } from './utils';

export interface ReplacementCandidate {
  soldier: Soldier;
  totalPoints: number;
  warnings: AssignmentWarning[];
  /**
   * 0 = regular soldier with no hard rule broken,
   * 1 = eligible only thanks to the grace period (new soldier),
   * 2 = breaks a hard rule and is not a real recommendation.
   */
  tier: 0 | 1 | 2;
}

/**
 * Ranks every soldier for replacing the soldier currently on one assignment.
 * Fully eligible regular soldiers come first (lowest total points first), then
 * grace-period soldiers, then everyone with a hard conflict (constraint,
 * exemption, overlap, rest rule or inactivity). Missing range is only a soft
 * warning for now because range statuses are not maintained in the system.
 */
export function getReplacementCandidates({
  data,
  duty,
  assignment,
  schedule,
  monthPoints,
}: {
  data: AppData;
  duty: DutyType;
  assignment: Assignment;
  schedule: MonthSchedule;
  monthPoints: Map<string, number>;
}): ReplacementCandidate[] {
  const end = assignmentEnd(assignment);
  return data.soldiers
    .filter((item) => item.isActive || item.id === assignment.soldierId)
    .map((item) => {
      const warnings = getAssignmentWarnings({
        soldier: item,
        duty,
        start: assignment.date,
        end,
        data,
        assignments: schedule.assignments,
        ignoreAssignmentId: assignment.id,
      });
      const hard = warnings.some((warning) => warning.severity === 'hard');
      const grace =
        warnings.some((warning) => warning.code === 'grace') ||
        isGraceForStart(item, assignment.date);
      const tier: ReplacementCandidate['tier'] = hard ? 2 : grace ? 1 : 0;
      return {
        soldier: item,
        totalPoints: round2(item.points + (monthPoints.get(item.id) ?? 0)),
        warnings,
        tier,
      };
    })
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        a.totalPoints - b.totalPoints ||
        a.soldier.fullName.localeCompare(b.soldier.fullName, 'he'),
    );
}
