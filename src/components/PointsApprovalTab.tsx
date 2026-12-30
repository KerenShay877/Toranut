import { useMemo } from 'react';
import type { AppData } from '../types';
import { formatHebrewMonth } from '../lib/dates';
import {
  commitMonthPoints,
  getCommittedMonths,
  getMonthDutyCounts,
  getMonthPoints,
  uncommitMonthPoints,
} from '../lib/points';
import { formatPoints } from '../lib/utils';
import { Badge, Button, Card } from './ui';

interface Props {
  data: AppData;
  month: string;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
}

/** `dd.mm.yyyy` for the approval date, or a dash when it was never saved. */
function formatApprovalDate(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Admin-only approval screen: month by month, the admin approves the duties the
 * board produced and their points are added to each soldier's balance. It is
 * separate from the public points table on purpose — the table stays a clean
 * read-only ledger.
 */
export default function PointsApprovalTab({ data, month, onChange, notify }: Props) {
  const schedule = data.schedules[month];
  const monthPoints = useMemo(() => getMonthPoints(schedule, data), [schedule, data]);
  const monthDuties = useMemo(() => getMonthDutyCounts(schedule), [schedule]);
  const committedMonths = useMemo(() => getCommittedMonths(data), [data]);

  const rows = useMemo(() => {
    if (!schedule) return [];
    const pointsById = schedule.committed ? schedule.committedPoints : Object.fromEntries(monthPoints);
    return data.soldiers
      .map((soldier) => ({
        soldier,
        duties: monthDuties.get(soldier.id) ?? 0,
        points: pointsById[soldier.id] ?? 0,
      }))
      .filter((row) => row.duties > 0 || row.points > 0)
      .sort(
        (a, b) =>
          b.points - a.points || a.soldier.fullName.localeCompare(b.soldier.fullName, 'he'),
      );
  }, [data.soldiers, schedule, monthPoints, monthDuties]);

  const monthDutyCount = schedule?.assignments.filter(
    (assignment) => assignment.soldierId,
  ).length ?? 0;
  const monthTotalPoints = [...monthPoints.values()].reduce((sum, value) => sum + value, 0);

  const commitMonth = () => {
    if (!schedule || schedule.committed) return;
    const missing = schedule.assignments.filter((assignment) => !assignment.soldierId).length;
    if (
      missing > 0 &&
      !window.confirm(
        `קיימות ${missing} משבצות שלא אוישו והן אינן מוצגות בלוח. לאשר את השיבוץ ולעדכן ניקוד בכל זאת?`,
      )
    ) {
      return;
    }
    onChange((prev) => commitMonthPoints(prev, month));
    notify('הניקוד של החודש נוסף לטבלה');
  };

  const uncommitMonth = () => {
    if (!schedule || !schedule.committed) return;
    if (!window.confirm('לבטל את אישור הניקוד ולהפחית אותו מהניקוד המצטבר?')) return;
    onChange((prev) => uncommitMonthPoints(prev, month));
    notify('אישור הניקוד בוטל');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">אישור ניקוד</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          אישור התורנויות של החודש והוספת הניקוד לכל חייל. תורנויות בסופש (שישי–שבת)
          מזכות ב־1.5 מהניקוד הרגיל, למעט הגנ״ש.
        </p>
      </div>

      <Card className="border-indigo-200/70 bg-indigo-50/50 dark:border-indigo-400/30 dark:bg-indigo-500/5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              אישור ניקוד — {formatHebrewMonth(month)}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              האישור מוסיף את ניקוד החודש לניקוד המצטבר של כל חייל.
            </p>
          </div>
          {schedule?.committed ? (
            <Badge tone="success">
              אושר ב־{formatApprovalDate(schedule.committedAt)}
            </Badge>
          ) : (
            <Badge tone="soft">ממתין לאישור</Badge>
          )}
        </div>

        {schedule ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-sm text-slate-600 dark:text-slate-300">
                {monthDutyCount} תורנויות משובצות
              </span>
              <span className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                {formatPoints(monthTotalPoints)} נקודות
              </span>
              {schedule.committed ? (
                <Button variant="danger" onClick={uncommitMonth} className="text-xs sm:text-sm">
                  בטל אישור ניקוד
                </Button>
              ) : (
                <Button
                  variant="success"
                  onClick={commitMonth}
                  disabled={monthDutyCount === 0}
                  className="text-xs font-semibold sm:text-sm"
                >
                  אשר ועדכן ניקוד
                </Button>
              )}
            </div>

            <div className="mt-4">
              {rows.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  אין תורנויות משובצות בחודש זה.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-right text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <th className="px-4 py-2.5 font-medium">חייל</th>
                        <th className="px-4 py-2.5 font-medium">תורנויות בחודש</th>
                        <th className="px-4 py-2.5 font-medium">
                          {schedule.committed ? 'ניקוד שאושר' : 'ניקוד שיתווסף'}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ soldier, duties, points }) => (
                        <tr
                          key={soldier.id}
                          className="border-t border-slate-100 dark:border-slate-800"
                        >
                          <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">
                            {soldier.fullName}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                            {duties}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-indigo-700 dark:text-indigo-300">
                            <span dir="ltr">+{formatPoints(points)}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            אין שיבוץ לחודש זה.
          </p>
        )}
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              היסטוריית אישורים
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              כל חודש שאושר, מתי אושר וכמה ניקוד הוא הוסיף.
            </p>
          </div>
          <Badge tone="info">
            {committedMonths.length === 1 ? 'חודש אחד' : `${committedMonths.length} חודשים`}
          </Badge>
        </div>

        {committedMonths.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            עוד לא אושר חודש.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-right text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-4 py-2.5 font-medium">חודש</th>
                  <th className="px-4 py-2.5 font-medium">תורנויות</th>
                  <th className="px-4 py-2.5 font-medium">ניקוד שנוסף</th>
                  <th className="px-4 py-2.5 font-medium">תאריך אישור</th>
                </tr>
              </thead>
              <tbody>
                {committedMonths.map((item) => (
                  <tr
                    key={item.month}
                    className="border-t border-slate-100 dark:border-slate-800"
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">
                      {formatHebrewMonth(item.month)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                      {item.duties}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-indigo-700 dark:text-indigo-300">
                      {formatPoints(item.points)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                      {formatApprovalDate(item.committedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
