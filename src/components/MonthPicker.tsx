import { HEBREW_MONTHS, addMonth, pad2, toMonthKey } from '../lib/dates';

interface Props {
  month: string;
  onChange: (month: string) => void;
}

const selectClass =
  'cursor-pointer rounded-lg bg-transparent px-1 py-1 text-sm font-semibold text-slate-800 outline-none transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800';

const arrowClass =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg font-bold leading-none text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100';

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

/**
 * Compact month switcher: previous / next arrows around the month and year
 * selects, with a "היום" shortcut that appears only when another month is
 * shown.
 */
export default function MonthPicker({ month, onChange }: Props) {
  const months = allowedMonths();
  const years = Array.from(new Set(months.map((key) => Number(key.slice(0, 4))))).sort(
    (a, b) => b - a,
  );

  const [yearPart, monthPart] = month.split('-');
  const year = Number(yearPart);
  const monthIndex = Number(monthPart) - 1;
  const currentMonth = toMonthKey(new Date());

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
    <div className="flex items-center gap-1">
      <div
        className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm dark:border-slate-700 dark:bg-slate-900"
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

        <span aria-hidden="true" className="h-4 w-px bg-slate-200 dark:bg-slate-700" />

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
      </div>

      {month !== currentMonth && (
        <button
          type="button"
          onClick={() => onChange(currentMonth)}
          title="חזרה לחודש הנוכחי"
          className="h-9 shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-200 dark:hover:bg-slate-800"
        >
          היום
        </button>
      )}
    </div>
  );
}
