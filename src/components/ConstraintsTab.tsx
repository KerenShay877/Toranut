import { useMemo } from 'react';
import type { AppData } from '../types';
import {
  formatHebrewDate,
  formatHebrewMonth,
  formatShortDate,
  getMonthDates,
  isWeekendDate,
  todayKey,
  weekdayLetter,
} from '../lib/dates';
import { blockLength, groupConstraintDays } from '../lib/constraints';
import { Badge, Card, EmptyState } from './ui';

interface Props {
  data: AppData;
  month: string;
}

/**
 * Admin overview of every constraint the soldiers marked. Read-only on
 * purpose: only the soldier edits his own constraints from his personal area.
 */
export default function ConstraintsTab({ data, month }: Props) {
  const soldiers = useMemo(
    () =>
      [...data.soldiers]
        .filter((soldier) => soldier.isActive)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'he')),
    [data.soldiers],
  );
  const dates = useMemo(() => getMonthDates(month), [month]);
  const today = todayKey();

  const constraintByKey = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const constraint of data.constraints) {
      if (constraint.date.startsWith(month)) {
        map.set(`${constraint.soldierId}|${constraint.date}`, constraint.reason);
      }
    }
    return map;
  }, [data.constraints, month]);

  const soldiersWithConstraint = useMemo(() => {
    const ids = new Set<string>();
    for (const key of constraintByKey.keys()) ids.add(key.split('|')[0]!);
    return ids.size;
  }, [constraintByKey]);

  const details = useMemo(
    () =>
      soldiers
        .map((soldier) => ({
          soldier,
          blocks: groupConstraintDays(
            data.constraints
              .filter(
                (constraint) =>
                  constraint.soldierId === soldier.id && constraint.date.startsWith(month),
              )
              .map((constraint) => ({ date: constraint.date, reason: constraint.reason })),
          ),
        }))
        .filter((entry) => entry.blocks.length > 0),
    [soldiers, data.constraints, month],
  );

  if (soldiers.length === 0) {
    return (
      <EmptyState
        icon="🚫"
        title="אין חיילים פעילים"
        description="כאן יופיעו האילוצים שהחיילים מסמנים באזור האישי שלהם. צריך להוסיף חיילים בלשונית חיילים."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            אילוצים חודשיים
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            כל האילוצים שכל החיילים סימנו ל{formatHebrewMonth(month)}. החייל מסמן ומעדכן
            אותם באזור האישי — כאן זה צפייה בלבד, בלי מחיקה או עריכה.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="hard">ימי אילוץ: {constraintByKey.size}</Badge>
          <Badge tone="info">חיילים עם אילוץ: {soldiersWithConstraint}</Badge>
        </div>
      </div>

      <Card className="p-0">
        <div className="max-h-[70vh] overflow-auto">
          <table className="border-collapse text-xs">
            <thead>
              <tr>
                <th className="sticky right-0 top-0 z-20 min-w-36 border border-slate-200 bg-slate-50 px-2 py-1.5 text-right dark:border-slate-700 dark:bg-slate-800">
                  חייל / תאריך
                </th>
                {dates.map((date) => {
                  const weekend = isWeekendDate(date);
                  const isToday = date === today;
                  return (
                    <th
                      key={date}
                      title={formatHebrewDate(date)}
                      className={`sticky top-0 z-10 border px-1 py-1 text-center ${
                        weekend
                          ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      } ${isToday ? 'ring-2 ring-inset ring-indigo-400 dark:ring-indigo-300' : ''}`}
                    >
                      <div className="font-semibold">{Number(date.slice(-2))}</div>
                      <div
                        className={
                          weekend
                            ? 'text-[10px] text-amber-600 dark:text-amber-300'
                            : 'text-[10px] text-slate-400 dark:text-slate-500'
                        }
                      >
                        {weekdayLetter(date)}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {soldiers.map((soldier) => (
                <tr key={soldier.id}>
                  <th className="sticky right-0 z-10 border border-slate-200 bg-white px-2 py-1 text-right font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    {soldier.fullName}
                  </th>
                  {dates.map((date) => {
                    const key = `${soldier.id}|${date}`;
                    const marked = constraintByKey.has(key);
                    const reason = constraintByKey.get(key);
                    return (
                      <td
                        key={date}
                        className="border border-slate-100 p-0.5 text-center dark:border-slate-800"
                      >
                        <span
                          title={`${soldier.fullName} · ${formatHebrewDate(date)}${
                            marked ? ` — ${reason || 'לא זמין (ללא סיבה)'}` : ' — זמין'
                          }`}
                          className={`mx-auto flex h-7 w-7 items-center justify-center rounded text-[11px] font-bold select-none ${
                            marked
                              ? 'bg-rose-500 text-white shadow-sm dark:bg-rose-500/80'
                              : 'text-transparent'
                          }`}
                        >
                          {marked ? '✕' : '·'}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h3 className="mb-1 text-base font-bold text-slate-800 dark:text-slate-100">
          פירוט וסיבות
        </h3>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          כל רצף ימים מסומן מופיע כאן עם הסיבה שהחייל כתב.
        </p>

        {details.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            אין אילוצים לחודש זה.
          </p>
        ) : (
          <div className="space-y-3">
            {details.map(({ soldier, blocks }) => (
              <div
                key={soldier.id}
                className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {soldier.fullName}
                  </span>
                  <Badge tone="soft">
                    {blocks.reduce((sum, block) => sum + blockLength(block), 0)} ימים
                  </Badge>
                </div>
                <ul className="space-y-1.5">
                  {blocks.map((block) => (
                    <li
                      key={`${block.start}-${block.reason}`}
                      className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-lg bg-slate-50 px-2 py-1.5 text-sm dark:bg-slate-800/60"
                    >
                      <span dir="ltr" className="font-semibold text-slate-700 dark:text-slate-200">
                        {blockLength(block) === 1
                          ? formatShortDate(block.start)
                          : `${formatShortDate(block.start)}–${formatShortDate(block.end)}`}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {blockLength(block) === 1 ? 'יום אחד' : `${blockLength(block)} ימים`}
                      </span>
                      <span className="text-slate-700 dark:text-slate-300">
                        {block.reason || 'ללא סיבה'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-rose-500 text-[10px] text-white dark:bg-rose-500/80">
            ✕
          </span>
          יום לא זמין — החייל לא ישובץ בו
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-4 w-4 rounded border border-slate-200 dark:border-slate-700" />
          זמין לשיבוץ
        </span>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          האילוצים נקבעים על ידי החייל באזור האישי
        </span>
      </div>
    </div>
  );
}
