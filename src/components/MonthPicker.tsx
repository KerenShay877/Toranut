import { HEBREW_MONTHS, addMonth, pad2, toMonthKey } from '../lib/dates';

interface Props {
  month: string;
  onChange: (month: string) => void;
}

const selectClass =
  'cursor-pointer rounded-lg bg-transparent px-1 py-1 text-sm font-bold text-slate-800 outline-none transition hover:bg-white/70 focus:bg-white dark:text-slate-100 dark:hover:bg-slate-800/70 dark:focus:bg-slate-800';

const arrowClass =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-lg font-bold leading-none text-indigo-600 shadow-sm ring-1 ring-indigo-100 transition hover:bg-indigo-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-indigo-600 dark:bg-slate-800 dark:text-indigo-300 dark:ring-slate-700 dark:hover:bg-indigo-500 dark:hover:text-white dark:disabled:hover:bg-slate-800 dark:disabled:hover:text-indigo-300';

/**
 * Months the app may show: the previous month (so last month's points can still
 * be reviewed), the current month, and the whole next year. Older months are
 * history nobody needs and are hidden.
 */
function allowedMonths(): string[] {
  const now = new Date();
  const first = addMonth(toMonthKey(now), -1);
  const last = `${now.getFullYear() + 1}-12`;
  const list: string[] = [];
  let cursor = first;
  while (cursor <= last && list.length < 36) {
    list.push(cursor);
    cursor = addMonth(cursor, 1);
  }
  return list;
}

export default function MonthPicker({ month, onChange }: Props) {
  const months = allowedMonths();
  const years = Array.from(
    new Set(months.map((key) => Number(key.slice(0, 4)))),
  ).sort((a, b) => b - a);

  const [yearPart, monthPart] = month.split('-');
  const year = Number(yearPart);
  const monthIndex = Number(monthPart) - 1;

  const monthOptions = months.filter((key) => key.startsWith(`${year}-`));
  const index = months.indexOf(month);
  const canGoBack = index > 0;
  const canGoForward = index >= 0 && index < months.length - 1;

  const jump = (nextYear: number, nextMonthIndex: number) => {
    const key = `${nextYear}-${pad2(nextMonthIndex + 1)}`;
    if (months.includes(key)) {
      onChange(key);
      return;
    }
    const fallback = months.find((item) => item.startsWith(`${nextYear}-`));
    if (fallback) onChange(fallback);
  };

  const step = (delta: number) => {
    const next = months[index + delta];
    if (next) onChange(next);
  };

  return (
    <div
      className="flex items-center gap-1 rounded-2xl border border-indigo-200/90 bg-gradient-to-l from-indigo-50 via-white to-fuchsia-50 p-1 shadow-sm dark:border-indigo-400/25 dark:from-indigo-500/10 dark:via-slate-900 dark:to-fuchsia-500/10"
      role="group"
      aria-label="בחירת חודש"
    >
      <button
        type="button"
        title="חודש קודם"
        aria-label="חודש קודם"
        onClick={() => step(-1)}
        disabled={!canGoBack}
        className={arrowClass}
      >
        ›
      </button>

      <span className="px-1 text-base leading-none" aria-hidden="true">
        🗓️
      </span>

      <select
        value={monthIndex}
        onChange={(event) => jump(year, Number(event.target.value))}
        className={selectClass}
        aria-label="חודש"
      >
        {monthOptions.map((key) => {
          const value = Number(key.slice(5, 7)) - 1;
          return (
            <option key={key} value={value}>
              {HEBREW_MONTHS[value]}
            </option>
          );
        })}
      </select>

      <select
        value={year}
        onChange={(event) => jump(Number(event.target.value), monthIndex)}
        className={`${selectClass} tabular-nums`}
        aria-label="שנה"
        dir="ltr"
      >
        {years.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>

      <button
        type="button"
        title="חודש הבא"
        aria-label="חודש הבא"
        onClick={() => step(1)}
        disabled={!canGoForward}
        className={arrowClass}
      >
        ‹
      </button>

      <button
        type="button"
        onClick={() => onChange(toMonthKey(new Date()))}
        className="ms-0.5 rounded-full bg-white/80 px-2 py-1 text-[11px] font-bold text-indigo-700 shadow-sm ring-1 ring-indigo-100 transition hover:bg-indigo-600 hover:text-white dark:bg-slate-800/80 dark:text-indigo-200 dark:ring-slate-700 dark:hover:bg-indigo-500 dark:hover:text-white"
        title="חזרה לחודש הנוכחי"
      >
        היום
      </button>
    </div>
  );
}
