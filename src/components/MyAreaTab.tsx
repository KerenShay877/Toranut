import { useEffect, useMemo, useState } from 'react';
import type { AppData } from '../types';
import { getDutyColorStyle } from '../constants';
import {
  daysBetween,
  eachDate,
  formatHebrewDate,
  formatHebrewMonth,
  formatShortDate,
  getMonthDates,
  todayKey,
  weekdayOf,
} from '../lib/dates';
import { blockLength, groupConstraintDays } from '../lib/constraints';
import type { ConstraintBlock } from '../lib/constraints';
import { assignmentEnd, isInGrace } from '../lib/slots';
import { Badge, Button, Card, inputClass } from './ui';

const WEEKDAY_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];

interface Props {
  data: AppData;
  month: string;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
}

/** One run of consecutive constrained days and its reason. */
function ConstraintReasonEditor({
  block,
  onSave,
  onRemove,
}: {
  block: ConstraintBlock;
  onSave: (reason: string) => void;
  onRemove: () => void;
}) {
  const [value, setValue] = useState(block.reason);
  const length = blockLength(block);

  useEffect(() => {
    setValue(block.reason);
  }, [block.reason, block.start]);

  const label =
    length === 1
      ? formatHebrewDate(block.start)
      : `${formatShortDate(block.start)}–${formatShortDate(block.end)} · ${length} ימים`;

  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-2 dark:border-rose-400/30 dark:bg-rose-500/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-rose-800 dark:text-rose-200">{label}</span>
        <button
          type="button"
          onClick={onRemove}
          className="text-xs font-medium text-rose-700 underline decoration-dotted hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-100"
        >
          הסרת האילוץ
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          className={`${inputClass} grow`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder='סיבת האילוץ — למשל: חופשה בחו"ל'
        />
        <Button
          onClick={() => onSave(value)}
          disabled={value.trim() === block.reason.trim()}
        >
          שמירה
        </Button>
      </div>
    </div>
  );
}

export default function MyAreaTab({ data, month, onChange, notify }: Props) {
  const soldier =
    data.soldiers.find((item) => item.id === data.settings.currentSoldierId) ?? null;

  const dates = useMemo(() => getMonthDates(month), [month]);
  const today = todayKey();
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [rangeReason, setRangeReason] = useState('');

  /** Every constraint of this soldier, across all months. */
  const soldierConstraintsByDate = useMemo(() => {
    const map = new Map<string, string | undefined>();
    if (!soldier) return map;
    for (const constraint of data.constraints) {
      if (constraint.soldierId === soldier.id) {
        map.set(constraint.date, constraint.reason);
      }
    }
    return map;
  }, [data.constraints, soldier]);

  const constraintsByDate = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const [date, reason] of soldierConstraintsByDate) {
      if (date.startsWith(month)) map.set(date, reason);
    }
    return map;
  }, [soldierConstraintsByDate, month]);

  /**
   * Runs are grouped across month boundaries, so a vacation that starts in one
   * month and ends in the next stays one block with one reason.
   */
  const blocks = useMemo(() => {
    const monthStart = `${month}-01`;
    const monthEnd = dates[dates.length - 1] ?? monthStart;
    return groupConstraintDays(
      [...soldierConstraintsByDate.entries()].map(([date, reason]) => ({ date, reason })),
    ).filter((block) => block.start <= monthEnd && block.end >= monthStart);
  }, [soldierConstraintsByDate, month, dates]);

  const myAssignments = useMemo(() => {
    if (!soldier) return [];
    const schedule = data.schedules[month];
    if (!schedule) return [];
    return schedule.assignments
      .filter((assignment) => assignment.soldierId === soldier.id)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [data.schedules, soldier, month]);

  if (!soldier) {
    return (
      <Card className="text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          החשבון אינו מחובר. התחברו מחדש מהכפתור בסרגל העליון.
        </p>
      </Card>
    );
  }

  const toggleConstraint = (date: string) => {
    onChange((prev) => {
      const exists = prev.constraints.some(
        (constraint) => constraint.soldierId === soldier.id && constraint.date === date,
      );
      return {
        ...prev,
        constraints: exists
          ? prev.constraints.filter(
              (constraint) =>
                !(constraint.soldierId === soldier.id && constraint.date === date),
            )
          : [...prev.constraints, { month: date.slice(0, 7), soldierId: soldier.id, date }],
      };
    });
  };

  const setBlockReason = (blockDates: string[], reason: string) => {
    const trimmed = reason.trim();
    onChange((prev) => ({
      ...prev,
      constraints: prev.constraints.map((constraint) =>
        constraint.soldierId === soldier.id && blockDates.includes(constraint.date)
          ? { ...constraint, reason: trimmed || undefined }
          : constraint,
      ),
    }));
    notify(trimmed ? 'סיבת האילוץ נשמרה' : 'סיבת האילוץ נמחקה');
  };

  const removeBlock = (blockDates: string[]) => {
    onChange((prev) => ({
      ...prev,
      constraints: prev.constraints.filter(
        (constraint) =>
          !(constraint.soldierId === soldier.id && blockDates.includes(constraint.date)),
      ),
    }));
    notify(
      blockDates.length === 1 ? 'האילוץ הוסר' : `${blockDates.length} ימי אילוץ הוסרו`,
    );
  };

  const addConstraintRange = () => {
    if (!rangeStart || !rangeEnd) {
      notify('יש לבחור תאריך התחלה ותאריך סיום');
      return;
    }
    if (rangeEnd < rangeStart) {
      notify('תאריך הסיום חייב להיות אחרי תאריך ההתחלה');
      return;
    }
    const rangeDates = eachDate(rangeStart, rangeEnd);
    if (rangeDates.length === 0) {
      notify('לא נמצאו תאריכים בטווח');
      return;
    }
    const trimmedReason = rangeReason.trim().slice(0, 200);
    onChange((prev) => {
      const existingByDate = new Map(
        prev.constraints
          .filter((constraint) => constraint.soldierId === soldier.id)
          .map((constraint) => [constraint.date, constraint]),
      );
      const rangeSet = new Set(rangeDates);
      const next = prev.constraints.filter(
        (constraint) =>
          !(constraint.soldierId === soldier.id && rangeSet.has(constraint.date)),
      );
      for (const date of rangeDates) {
        const reason = trimmedReason || existingByDate.get(date)?.reason;
        next.push({
          month: date.slice(0, 7),
          soldierId: soldier.id,
          date,
          ...(reason ? { reason } : {}),
        });
      }
      return { ...prev, constraints: next };
    });
    notify(
      rangeDates.length === 1
        ? 'נוסף יום אילוץ אחד'
        : `נוספו ${rangeDates.length} ימי אילוץ`,
    );
    setRangeStart('');
    setRangeEnd('');
    setRangeReason('');
  };

  const daysLeft = soldier.graceUntil
    ? Math.max(0, daysBetween(today, soldier.graceUntil))
    : 0;

  const cells: (string | null)[] = [];
  if (dates.length > 0) {
    for (let index = 0; index < weekdayOf(dates[0]!); index += 1) cells.push(null);
    cells.push(...dates);
    while (cells.length % 7 !== 0) cells.push(null);
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
          האזור שלי — {soldier.fullName}
        </h2>
      </div>

      {isInGrace(soldier, today) && soldier.graceUntil && (
        <Card className="border-indigo-200 bg-gradient-to-l from-indigo-50 to-white dark:border-indigo-400/30 dark:from-indigo-500/10 dark:to-slate-900/70">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  אתה חייל חדש
                </h3>
                <Badge tone="indigo">תקופת חסד</Badge>
              </div>
              <p className="mt-1 text-sm text-indigo-900 dark:text-indigo-100">
                עד {formatHebrewDate(soldier.graceUntil)} תשובץ לתורנות רק כשאין חייל אחר
                זמין.
              </p>
              <p className="mt-1 text-xs text-indigo-700/80 dark:text-indigo-200/80">
                אחרי התאריך הזה תיכנס לרשימה הרגילה, והשיבוץ האוטומטי יתחשב בך כמו בכל חייל.
              </p>
            </div>
            <div className="rounded-xl bg-white/80 px-3 py-2 text-center shadow-sm dark:bg-slate-900/60">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-indigo-700 dark:text-indigo-200">
                {daysLeft}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                {daysLeft === 0 ? 'היום האחרון' : daysLeft === 1 ? 'יום' : 'ימים'}
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
            האילוצים שלי — {formatHebrewMonth(month)}
          </h3>
          <Badge tone={constraintsByDate.size > 0 ? 'hard' : 'info'}>
            {constraintsByDate.size === 0
              ? 'אין אילוצים'
              : constraintsByDate.size === 1
                ? 'יום אחד מסומן'
                : `${constraintsByDate.size} ימים מסומנים`}
          </Badge>
        </div>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          לחיצה על יום מסמנת אותו כלא זמין. אפשר גם להוסיף טווח תאריכים — גם אם
          הוא מתחיל בחודש אחד ומסתיים בחודש אחר. למטה אפשר לכתוב סיבה לכל רצף ימים מסומן.
        </p>

        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-400/30 dark:bg-rose-500/5">
          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            הוספת טווח תאריכים
          </h4>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            בוחרים תאריך התחלה ותאריך סיום. כל הימים בטווח יסומנו כאילוץ, גם כשהטווח
            עובר בין חודשים.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto]">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                מתאריך
              </span>
              <input
                type="date"
                className={inputClass}
                value={rangeStart}
                onChange={(event) => setRangeStart(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                עד תאריך
              </span>
              <input
                type="date"
                className={inputClass}
                value={rangeEnd}
                onChange={(event) => setRangeEnd(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                סיבה (אופציונלי)
              </span>
              <input
                className={inputClass}
                value={rangeReason}
                maxLength={200}
                onChange={(event) => setRangeReason(event.target.value)}
                placeholder='למשל: חופשה בחו"ל'
              />
            </label>
            <div className="flex items-end">
              <Button variant="primary" className="w-full" onClick={addConstraintRange}>
                הוספת הטווח
              </Button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
          {WEEKDAY_LETTERS.map((letter) => (
            <div key={letter} className="py-1">
              {letter}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {cells.map((date, index) => {
            if (!date) return <div key={`blank-${index}`} />;
            const reason = constraintsByDate.get(date);
            const marked = constraintsByDate.has(date);
            const isToday = date === today;
            return (
              <button
                key={date}
                type="button"
                aria-pressed={marked}
                onClick={() => toggleConstraint(date)}
                title={`${formatHebrewDate(date)}${
                  reason ? ` — ${reason}` : marked ? ' — לא זמין' : ''
                }`}
                className={`relative flex min-h-[3rem] flex-col items-center justify-center overflow-hidden rounded-xl border px-1 py-1 text-center transition sm:min-h-[3.25rem] ${
                  marked
                    ? 'border-rose-500 bg-rose-500 text-white shadow-md shadow-rose-500/25 hover:bg-rose-600 dark:border-rose-400 dark:bg-rose-600 dark:hover:bg-rose-500'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-rose-400/50 dark:hover:bg-rose-500/10'
                } ${
                  isToday && !marked
                    ? 'ring-2 ring-indigo-400/70 ring-offset-1 dark:ring-offset-slate-950'
                    : ''
                }`}
              >
                {marked && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center text-[2.6rem] font-black leading-none text-white/25"
                  >
                    ✕
                  </span>
                )}
                <span className="relative text-sm font-bold">{Number(date.slice(-2))}</span>
                {marked && reason && (
                  <span className="relative mt-0.5 w-full truncate text-[10px] font-semibold text-white/90">
                    {reason}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {blocks.length > 0 && (
          <div className="mt-4 space-y-2">
            <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">
              למה לא זמין?
            </h4>
            {blocks.map((block) => (
              <ConstraintReasonEditor
                key={`${block.start}-${block.end}-${block.reason}`}
                block={block}
                onSave={(reason) => setBlockReason(block.dates, reason)}
                onRemove={() => removeBlock(block.dates)}
              />
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="mb-3 text-base font-bold text-slate-800 dark:text-slate-100">
          התורנויות שלי — {formatHebrewMonth(month)}
        </h3>
        {myAssignments.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            אין תורנויות משובצות בחודש זה.
          </p>
        ) : (
          <ul className="space-y-2">
            {myAssignments.map((assignment) => {
              const duty = data.dutyTypes.find((item) => item.id === assignment.dutyTypeId);
              if (!duty) return null;
              const colors = getDutyColorStyle(duty.color);
              return (
                <li
                  key={assignment.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${colors.soft}`}
                  style={colors.vars}
                >
                  <span className="font-semibold">{duty.nameHe}</span>
                  <span className="text-sm">
                    <span dir="ltr" className="inline-block">
                      {formatHebrewDate(assignment.date)}
                      {assignmentEnd(assignment) !== assignment.date
                        ? ` – ${formatHebrewDate(assignmentEnd(assignment))}`
                        : ''}
                    </span>
                  </span>
                  <span dir="ltr" className="text-sm font-medium">
                    {assignment.startTime ?? duty.defaultStartTime}–
                    {assignment.endTime ?? duty.defaultEndTime}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
