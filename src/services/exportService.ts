import type { AppData, Assignment, DutyType } from '../types';
import { formatHebrewDate, formatHebrewMonth, formatShortDate } from '../lib/dates';
import { assignmentEnd } from '../lib/slots';

/** Left-to-right mark: keeps time and date ranges readable inside RTL text. */
const LRM = '\u200E';

function dutyOf(data: AppData, assignment: Assignment): DutyType | undefined {
  return data.dutyTypes.find((duty) => duty.id === assignment.dutyTypeId);
}

function sortedAssignments(schedule: { assignments: Assignment[] }): Assignment[] {
  return [...schedule.assignments].sort(
    (a, b) => a.date.localeCompare(b.date) || a.dutyTypeId.localeCompare(b.dutyTypeId),
  );
}

function soldierLabel(data: AppData, assignment: Assignment): string {
  const name = data.soldiers.find((soldier) => soldier.id === assignment.soldierId)?.fullName;
  if (!name) return 'חייל לא קיים';
  const grace = data.soldiers.find((soldier) => soldier.id === assignment.soldierId)?.graceUntil;
  const isNew = grace && assignment.date <= grace;
  return isNew ? `${name} (חדש)` : name;
}

export function buildWhatsappText(data: AppData, month: string): string {
  const schedule = data.schedules[month];
  if (!schedule) return '';

  const orderOf = new Map(data.dutyTypes.map((duty, index) => [duty.id, index]));
  const daily: Assignment[] = [];
  const blocks: Assignment[] = [];

  for (const assignment of sortedAssignments(schedule)) {
    if (!dutyOf(data, assignment) || !assignment.soldierId) continue;
    if (assignment.endDate && assignment.endDate !== assignment.date) blocks.push(assignment);
    else daily.push(assignment);
  }

  const hoursOf = (assignment: Assignment): string => {
    const duty = dutyOf(data, assignment)!;
    return `${LRM}${assignment.startTime ?? duty.defaultStartTime}–${
      assignment.endTime ?? duty.defaultEndTime
    }${LRM}`;
  };

  const lines: string[] = [`*שיבוץ תורנויות — ${formatHebrewMonth(month)}*`];

  if (daily.length > 0) {
    lines.push('', '*תורנויות יומיות*');
    const byDate = new Map<string, Assignment[]>();
    for (const assignment of daily) {
      const list = byDate.get(assignment.date) ?? [];
      list.push(assignment);
      byDate.set(assignment.date, list);
    }
    for (const [date, dayAssignments] of [...byDate.entries()].sort((a, b) =>
      a[0].localeCompare(b[0]),
    )) {
      lines.push('', `*${formatHebrewDate(date)}*`);
      for (const assignment of dayAssignments.sort(
        (a, b) => (orderOf.get(a.dutyTypeId) ?? 0) - (orderOf.get(b.dutyTypeId) ?? 0),
      )) {
        const duty = dutyOf(data, assignment)!;
        lines.push(
          `• ${duty.nameHe} (${hoursOf(assignment)}): ${soldierLabel(data, assignment)}`,
        );
      }
    }
  }

  if (blocks.length > 0) {
    lines.push('', '*תורנויות רב-יומיות*');
    for (const assignment of blocks.sort((a, b) => a.date.localeCompare(b.date))) {
      const duty = dutyOf(data, assignment)!;
      lines.push(
        `• ${duty.nameHe} (${LRM}${formatShortDate(assignment.date)}–${formatShortDate(
          assignmentEnd(assignment),
        )}${LRM}, ${hoursOf(assignment)}): ${soldierLabel(data, assignment)}`,
      );
    }
  }

  lines.push('', 'בשורות טובות 🇮🇱');
  return lines.join('\n');
}
