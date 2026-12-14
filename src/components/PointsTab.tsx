import { useMemo, useState } from 'react';
import type { AppData } from '../types';
import { DUTY_COLORS } from '../constants';
import { formatHebrewMonth } from '../lib/dates';
import { getMonthDutyCounts, getMonthPoints } from '../lib/points';
import { formatPoints } from '../lib/utils';
import { Badge, Button, Card } from './ui';

interface Props {
  data: AppData;
  month: string;
}

/**
 * Admin-only fairness screen. The table lives here instead of on the schedule
 * board so soldiers and guests never see everybody's score.
 */
export default function PointsTab({ data, month }: Props) {
  const [onlyActive, setOnlyActive] = useState(true);

  const schedule = data.schedules[month];
  const monthPoints = useMemo(() => getMonthPoints(schedule, data), [schedule, data]);
  const monthCounts = useMemo(() => getMonthDutyCounts(schedule), [schedule]);

  const rows = useMemo(() => {
    return data.soldiers
      .filter((soldier) => (onlyActive ? soldier.isActive : true))
      .map((soldier) => {
        const points = monthPoints.get(soldier.id) ?? 0;
        return {
          soldier,
          duties: monthCounts.get(soldier.id) ?? 0,
          points,
          total: schedule?.committed ? soldier.points : soldier.points + points,
        };
      })
      .sort(
        (a, b) =>
          b.points - a.points || a.soldier.fullName.localeCompare(b.soldier.fullName, 'he'),
      );
  }, [data.soldiers, monthPoints, monthCounts, schedule, onlyActive]);

  const totalMonthPoints = rows.reduce((sum, row) => sum + row.points, 0);
  const soldiersWithDuty = rows.filter((row) => row.duties > 0).length;
  const top = rows[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            טבלת ניקוד — {formatHebrewMonth(month)}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            מי קיבל מה החודש, ומה הניקוד המצטבר שלו.
          </p>
        </div>
        <Button onClick={() => setOnlyActive(!onlyActive)}>
          {onlyActive ? '👁️ הצג גם חיילים בארכיון' : '👁️ הסתר חיילים בארכיון'}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="border-indigo-200 bg-gradient-to-br from-indigo-50 to-white dark:border-indigo-400/30 dark:from-indigo-500/10 dark:to-slate-900/70">
          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
            ניקוד בחודש
          </p>
          <p className="mt-1 text-2xl font-extrabold text-indigo-900 dark:text-indigo-100">
            {formatPoints(totalMonthPoints)}
          </p>
        </Card>
        <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50 to-white dark:border-emerald-400/30 dark:from-emerald-500/10 dark:to-slate-900/70">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            חיילים עם תורנות
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-900 dark:text-emerald-100">
            {soldiersWithDuty}
          </p>
        </Card>
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-white dark:border-amber-400/30 dark:from-amber-500/10 dark:to-slate-900/70">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
            הכי הרבה ניקוד החודש
          </p>
          <p className="mt-1 truncate text-lg font-extrabold text-amber-900 dark:text-amber-100">
            {top && top.points > 0 ? `${top.soldier.fullName} · ${formatPoints(top.points)}` : '—'}
          </p>
        </Card>
      </div>

      {!schedule && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100">
          אין שיבוץ לחודש זה, לכן אין ניקוד חודשי להציג.
        </p>
      )}

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-right text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-4 py-3 font-medium">חייל</th>
                <th className="px-4 py-3 font-medium">תורנויות בחודש</th>
                <th className="px-4 py-3 font-medium">ניקוד בחודש</th>
                <th className="px-4 py-3 font-medium">ניקוד מצטבר</th>
                <th className="px-4 py-3 font-medium">
                  ניקוד לאחר החודש
                  {schedule && !schedule.committed && (
                    <span className="ms-1 font-normal text-amber-600 dark:text-amber-300">
                      (לא מאושר)
                    </span>
                  )}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ soldier, duties, points, total }) => (
                <tr
                  key={soldier.id}
                  className="border-t border-slate-100 transition hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                    {soldier.fullName}
                    {!soldier.isActive && (
                      <Badge tone="info" className="ms-2">
                        בארכיון
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{duties}</td>
                  <td className="px-4 py-3 font-semibold text-indigo-700 dark:text-indigo-300">
                    {formatPoints(points)}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {formatPoints(soldier.points)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${
                        schedule?.committed
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {formatPoints(total)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
