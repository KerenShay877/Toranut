import * as XLSX from 'xlsx';
import type { AppData, Assignment, DutyType } from '../types';
import {
  formatHebrewDate,
  formatHebrewMonth,
  formatShortDate,
  weekdayName,
} from '../lib/dates';
import { assignmentEnd } from '../lib/slots';
import { round2 } from '../lib/utils';

/** Left-to-right mark: keeps time and date ranges readable inside RTL text. */
const LRM = '\u200E';

function statusOf(assignment: Assignment): string {
  return assignment.isManualOverride ? 'שיבוץ ידני' : 'משובץ';
}

function dutyOf(data: AppData, assignment: Assignment): DutyType | undefined {
  return data.dutyTypes.find((duty) => duty.id === assignment.dutyTypeId);
}

function sortedAssignments(schedule: { assignments: Assignment[] }): Assignment[] {
  return [...schedule.assignments].sort(
    (a, b) => a.date.localeCompare(b.date) || a.dutyTypeId.localeCompare(b.dutyTypeId),
  );
}

function buildRows(data: AppData, month: string): (string | number)[][] {
  const schedule = data.schedules[month];
  const rows: (string | number)[][] = [
    [
      'תאריך התחלה',
      'תאריך סיום',
      'יום',
      'תורנות',
      'משעה',
      'עד שעה',
      'ניקוד',
      'חייל',
      'סטטוס',
      'הערות',
    ],
  ];
  if (!schedule) return rows;

  const soldierNames = new Map(data.soldiers.map((soldier) => [soldier.id, soldier.fullName]));

  for (const slot of sortedAssignments(schedule)) {
    const duty = dutyOf(data, slot);
    if (!duty || !slot.soldierId) continue;
    const end = assignmentEnd(slot);
    rows.push([
      slot.date,
      end,
      weekdayName(slot.date),
      duty.nameHe,
      slot.startTime ?? duty.defaultStartTime,
      slot.endTime ?? duty.defaultEndTime,
      duty.pointWeight,
      soldierNames.get(slot.soldierId) ?? 'חייל לא קיים',
      statusOf(slot),
      slot.note ?? '',
    ]);
  }
  return rows;
}

function buildSummaryRows(data: AppData, month: string): (string | number)[][] {
  const schedule = data.schedules[month];
  const monthPoints = new Map<string, number>();
  const monthCounts = new Map<string, number>();
  if (schedule) {
    for (const assignment of schedule.assignments) {
      if (!assignment.soldierId) continue;
      const duty = dutyOf(data, assignment);
      if (!duty) continue;
      monthPoints.set(
        assignment.soldierId,
        round2((monthPoints.get(assignment.soldierId) ?? 0) + duty.pointWeight),
      );
      monthCounts.set(assignment.soldierId, (monthCounts.get(assignment.soldierId) ?? 0) + 1);
    }
  }

  const rows: (string | number)[][] = [
    ['חייל', 'סטטוס', 'תורנויות בחודש', 'ניקוד בחודש', 'ניקוד מצטבר'],
  ];
  const soldiers = [...data.soldiers].sort(
    (a, b) => (monthPoints.get(b.id) ?? 0) - (monthPoints.get(a.id) ?? 0),
  );
  for (const soldier of soldiers) {
    rows.push([
      soldier.fullName,
      soldier.isActive ? 'פעיל' : 'לא פעיל',
      monthCounts.get(soldier.id) ?? 0,
      monthPoints.get(soldier.id) ?? 0,
      round2(soldier.points + (schedule?.committed ? 0 : (monthPoints.get(soldier.id) ?? 0))),
    ]);
  }
  return rows;
}

export function exportScheduleExcel(data: AppData, month: string): boolean {
  const schedule = data.schedules[month];
  if (!schedule) return false;

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(buildRows(data, month));
  sheet['!cols'] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 18 },
    { wch: 8 },
    { wch: 8 },
    { wch: 8 },
    { wch: 20 },
    { wch: 12 },
    { wch: 34 },
  ];

  const summary = XLSX.utils.aoa_to_sheet(buildSummaryRows(data, month));
  summary['!cols'] = [{ wch: 22 }, { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 12 }];

  XLSX.utils.book_append_sheet(workbook, sheet, 'שיבוץ');
  XLSX.utils.book_append_sheet(workbook, summary, 'סיכום ניקוד');

  workbook.Workbook = { Views: [{ RTL: true }] };
  XLSX.writeFile(workbook, `toranut-${month}.xlsx`);
  return true;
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
