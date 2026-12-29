import type {
  AppData,
  Assignment,
  DutyType,
  MonthlyConstraint,
  Soldier,
} from '../types';
import { EXEMPTION_LABELS } from '../constants';
import { formatShortDate, shiftDate } from './dates';
import { assignmentEnd, isGraceForStart, rangesOverlap } from './slots';

export function isExemptFromDuty(soldier: Soldier, duty: DutyType): boolean {
  return duty.blockedByExemptions.some((tag) => soldier.exemptions.includes(tag));
}

/** Weapon duties require a valid shooting range qualification. */
export function isMissingValidRange(soldier: Soldier, duty: DutyType): boolean {
  return duty.requiresValidRange && !soldier.hasValidRange;
}

export function getBlockedExemptionLabels(soldier: Soldier, duty: DutyType): string[] {
  return duty.blockedByExemptions
    .filter((tag) => soldier.exemptions.includes(tag))
    .map((tag) => EXEMPTION_LABELS[tag]);
}

/** All constrained dates of a soldier inside [start, end]. */
export function getConstraintDates(
  constraints: MonthlyConstraint[],
  soldierId: string,
  start: string,
  end: string,
): string[] {
  const dates = new Set<string>();
  for (const constraint of constraints) {
    if (
      constraint.soldierId === soldierId &&
      constraint.date >= start &&
      constraint.date <= end
    ) {
      dates.add(constraint.date);
    }
  }
  return [...dates].sort();
}

export function isConstrained(constraints: MonthlyConstraint[], soldierId: string, date: string): boolean {
  return constraints.some(
    (constraint) => constraint.soldierId === soldierId && constraint.date === date,
  );
}

export type WarningSeverity = 'hard' | 'soft' | 'info';

export interface AssignmentWarning {
  code: string;
  labelHe: string;
  severity: WarningSeverity;
}

interface WarningArgs {
  soldier: Soldier;
  duty: DutyType;
  start: string;
  end: string;
  data: AppData;
  assignments: Assignment[];
  /** The slot being edited, so it does not count as "already assigned". */
  ignoreAssignmentId?: string;
}

export function getAssignmentWarnings({
  soldier,
  duty,
  start,
  end,
  data,
  assignments,
  ignoreAssignmentId,
}: WarningArgs): AssignmentWarning[] {
  const warnings: AssignmentWarning[] = [];
  const relevant = assignments.filter(
    (assignment) => assignment.id !== ignoreAssignmentId && assignment.soldierId,
  );
  const mine = relevant.filter((assignment) => assignment.soldierId === soldier.id);

  if (!soldier.isActive) {
    warnings.push({ code: 'inactive', labelHe: 'החייל לא פעיל', severity: 'hard' });
  }

  if (isGraceForStart(soldier, start)) {
    warnings.push({
      code: 'grace',
      labelHe: `חייל חדש בתקופת חסד (עד ${formatShortDate(soldier.graceUntil!)})`,
      severity: 'soft',
    });
  }

  const constrained = getConstraintDates(data.constraints, soldier.id, start, end);
  if (constrained.length > 0) {
    const dates = constrained.map(formatShortDate).join(', ');
    warnings.push({
      code: 'constraint',
      labelHe: `אילוץ בתאריך ${dates}`,
      severity: 'hard',
    });
  }

  if (isExemptFromDuty(soldier, duty)) {
    const labels = getBlockedExemptionLabels(soldier, duty);
    warnings.push({
      code: 'exemption',
      labelHe: `יש פטור: ${labels.join(', ')}`,
      severity: 'hard',
    });
  }

  if (isMissingValidRange(soldier, duty)) {
    warnings.push({
      code: 'range',
      labelHe: 'אין מטווח בתוקף (אזהרה בלבד)',
      severity: 'soft',
    });
  }

  const overlapping = mine.filter((assignment) =>
    rangesOverlap(assignment.date, assignmentEnd(assignment), start, end),
  );
  if (overlapping.length > 0) {
    warnings.push({
      code: 'overlap',
      labelHe: 'כבר משובץ בתורנות חופפת',
      severity: 'hard',
    });
  }

  const previousDate = shiftDate(start, -1);
  const previous = mine.filter((assignment) => assignmentEnd(assignment) === previousDate);
  if (previous.length > 0) {
    warnings.push({
      code: 'previous-day',
      labelHe: 'משובץ ביום הקודם',
      severity: data.settings.enforceNoConsecutiveDays ? 'hard' : 'info',
    });

    const previousDutyIds = new Set(previous.map((assignment) => assignment.dutyTypeId));
    const previousWasNight = data.dutyTypes.some(
      (candidate) => previousDutyIds.has(candidate.id) && candidate.isNightOrMultiDay,
    );
    if (previousWasNight) {
      warnings.push({
        code: 'night-rest',
        labelHe: 'תורנות מחייבת מנוחה ביום הקודם — אין מנוחה מספקת',
        severity: 'hard',
      });
    }
  }

  const nextDate = shiftDate(end, 1);
  const next = mine.filter((assignment) => assignment.date === nextDate);
  if (next.length > 0) {
    if (duty.isNightOrMultiDay) {
      warnings.push({
        code: 'night-rest-next',
        labelHe: 'תורנות מחייבת מנוחה — אין יום מנוחה ביום שאחרי',
        severity: 'hard',
      });
    } else {
      warnings.push({ code: 'next-day', labelHe: 'משובץ ביום שאחרי', severity: 'info' });
    }
  }

  return warnings;
}
