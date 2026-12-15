import { useMemo } from 'react';
import type { AppData } from '../types';
import { DUTY_COLORS } from '../constants';
import { formatHebrewMonth } from '../lib/dates';
import {
  commitMonthPoints,
  getAllTimeDutyCounts,
  getCommittedMonths,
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
 * Admin-only fairness screen: the whole history of approved points, so the
 * balance that the scheduler uses is always visible in one place. Points are
 * added when the admin approves a month from here (or from the board) and are
 * never recalculated from the live schedule.
 */
export default function PointsTab({ data, month, onChange, notify }: Props) {
  const schedule = data.schedules[month];
  const monthPoints = useMemo(() => getMonthPoints(schedule, data), [schedule, data]);
  const committedMonths = useMemo(() => getCommittedMonths(data), [data]);
  const allTimeDuties = useMemo(() => getAllTimeDutyCounts(data), [data]);

  const rows = useMemo(() => {
    return data.soldiers
      .filter((soldier) => soldier.isActive)
      .map((soldier) => ({
        soldier,
        duties: allTimeDuties.get(soldier.id) ?? 0,
        points: soldier.points,
        pending: schedule && !schedule.committed ? (monthPoints.get(soldier.id) ?? 0) : 0,
      }))
      .sort(
        (a, b) =>
          b.points - a.points || a.soldier.fullName.localeCompare(b.soldier.fullName, 'he'),
      );
  }, [data.soldiers, allTimeDuties, monthPoints, schedule]);

  const monthDutyCount = schedule?.assignments.filter(
    (assignment) => assignment.soldierId,
  ).length ?? 0;
  const monthTotalPoints = [...monthPoints.values()].reduce((sum, value) => sum + value, 0);
  const totalApprovedDuties = committedMonths.reduce((sum, item) => sum + item.duties, 0);
  const totalPoints = rows.reduce((sum, row) => sum + row.points, 0);
  const pendingPoints = rows.reduce((sum, row) => sum + row.pending, 0);
  const top = rows.reduce<(typeof rows)[number] | null>(
    (best, row) => (!best || row.points > best.points ? row : best),
    null,
  );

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
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">טבלת ניקוד</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          הניקוד המצטבר של כל חייל בכל הזמנים — הוא מה שקובע את סדר השיבוץ.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-indigo-200 bg-gradient-to-br from-indigo-50 to-white dark:border-indigo-400/30 dark:from-indigo-500/10 dark:to-slate-900/70">
          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
            ניקוד מצטבר
          </p>
          <p className="mt-1 text-2xl font-extrabold text-indigo-900 dark:text-indigo-100">
            {formatPoints(totalPoints)}
          </p>
        </Card>
        <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50 to-white dark:border-emerald-400/30 dark:from-emerald-500/10 dark:to-slate-900/70">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            תורנויות שאושרו
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-900 dark:text-emerald-100">
            {totalApprovedDuties}
          </p>
        </Card>
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-white dark:border-amber-400/30 dark:from-amber-500/10 dark:to-slate-900/70">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
            ממתין לאישור · {formatHebrewMonth(month)}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-amber-900 dark:text-amber-100">
            {formatPoints(schedule?.committed ? 0 : pendingPoints)}
          </p>
        </Card>
        <Card className="border-slate-200 bg-gradient-to-br from-slate-50 to-white dark:border-slate-700 dark:from-slate-800/60 dark:to-slate-900/70">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            הכי הרבה ניקוד
          </p>
          <p className="mt-1 truncate text-lg font-extrabold text-slate-800 dark:text-slate-100">
            {top && top.points > 0 ? `${top.soldier.fullName} · ${formatPoints(top.points)}` : '—'}
          </p>
        </Card>
      </div>

      <Card className="border-indigo-200/70 bg-indigo-50/50 dark:border-indigo-400/30 dark:bg-indigo-500/5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              אישור ניקוד — {formatHebrewMonth(month)}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              האישור מוסיף את ניקוד החודש לניקוד המצטבר. מרגע האישור השורה בטבלה למעלה
              מתעדכנת, והחודש נכנס להיסטוריית האישורים.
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
        ) : (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            החודש הזה עדיין לא שובץ. אפשר לשבץ אותו בלוח השיבוצים ואז לאשר את הניקוד כאן.
          </p>
        )}
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-right text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-4 py-3 font-medium">חייל</th>
                <th className="px-4 py-3 font-medium">תורנויות שאושרו</th>
                <th className="px-4 py-3 font-medium">ניקוד מצטבר</th>
                <th className="px-4 py-3 font-medium">
                  ממתין לאישור
                  <span className="ms-1 font-normal text-slate-400 dark:text-slate-500">
                    ({formatHebrewMonth(month)})
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ soldier, duties, points, pending }) => (
                <tr
                  key={soldier.id}
                  className="border-t border-slate-100 transition hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                    {soldier.fullName}
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{duties}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">
                      {formatPoints(points)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {pending > 0 ? (
                      <span className="font-semibold text-amber-700 dark:text-amber-300">
                        +{formatPoints(pending)}
                      </span>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-600">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    אין חיילים פעילים להצגה.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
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
            עוד לא אושר חודש. אחרי האישור הראשון הוא יופיע כאן.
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

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
        <span className="font-medium text-slate-600 dark:text-slate-300">מקרא תורנויות:</span>
        {data.dutyTypes
          .filter((duty) => duty.isActive)
          .map((duty) => (
            <span key={duty.id} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${DUTY_COLORS[duty.color].dot}`} />
              {duty.nameHe} · {formatPoints(duty.pointWeight)}
            </span>
          ))}
      </div>
    </div>
  );
}
