import { useMemo } from 'react';
import type { AppData } from '../types';
import { DUTY_COLORS } from '../constants';
import { getAllTimeDutyCounts } from '../lib/points';
import { formatPoints } from '../lib/utils';
import { Card } from './ui';

interface Props {
  data: AppData;
}

/**
 * The public fairness table: how many approved duties every active soldier did
 * and the points he carries. It is read-only for everyone, and the admin adds
 * points from the separate approval screen.
 */
export default function PointsTab({ data }: Props) {
  const allTimeDuties = useMemo(() => getAllTimeDutyCounts(data), [data]);

  const rows = useMemo(
    () =>
      data.soldiers
        .filter((soldier) => soldier.isActive)
        .map((soldier) => ({
          soldier,
          duties: allTimeDuties.get(soldier.id) ?? 0,
          points: soldier.points,
        }))
        .sort(
          (a, b) =>
            b.points - a.points ||
            a.soldier.fullName.localeCompare(b.soldier.fullName, 'he'),
        ),
    [data.soldiers, allTimeDuties],
  );

  const totalPoints = rows.reduce((sum, row) => sum + row.points, 0);
  const totalDuties = rows.reduce((sum, row) => sum + row.duties, 0);
  const top = rows.find((row) => row.points > 0) ?? null;
  const myId =
    data.settings.currentRole === 'soldier' ? data.settings.currentSoldierId : null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">טבלת ניקוד</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          הניקוד המצטבר של כל חייל בכל הזמנים.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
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
            {totalDuties}
          </p>
        </Card>
        <Card className="border-slate-200 bg-gradient-to-br from-slate-50 to-white dark:border-slate-700 dark:from-slate-800/60 dark:to-slate-900/70">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            הכי הרבה ניקוד
          </p>
          <p className="mt-1 truncate text-lg font-extrabold text-slate-800 dark:text-slate-100">
            {top ? `${top.soldier.fullName} · ${formatPoints(top.points)}` : '—'}
          </p>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-right text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-3 py-3 font-medium">#</th>
                <th className="px-4 py-3 font-medium">חייל</th>
                <th className="px-4 py-3 font-medium">תורנויות שאושרו</th>
                <th className="px-4 py-3 font-medium">ניקוד מצטבר</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ soldier, duties, points }, index) => (
                <tr
                  key={soldier.id}
                  className={`border-t border-slate-100 transition dark:border-slate-800 ${
                    soldier.id === myId
                      ? 'bg-indigo-50/70 dark:bg-indigo-500/10'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        index === 0 && points > 0
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {index + 1}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                    {soldier.fullName}
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{duties}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">
                      {formatPoints(points)}
                    </span>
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
