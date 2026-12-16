import { HEBREW_MONTHS, addMonth, pad2, toMonthKey } from '../lib/dates';

interface Props {
  month: string;
  onChange: (month: string) => void;
}

const selectClass =
  'h-8 cursor-pointer appearance-none rounded-lg border-0 bg-transparent px-1.5 text-center text-xs font-semibold text-slate-800 outline-none transition hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-300 sm:px-2 sm:text-sm dark:text-slate-100 dark:hover:bg-slate-800 dark:focus-visible:ring-indigo-500/40';

const arrowClass =
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-500 sm:h-8 sm:w-8 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:disabled:hover:text-slate-400';

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4"
    >
      {direction === 'right' ? (
        <path d="M9 6l6 6-6 6" />
      ) : (
        <path d="M15 6l-6 6 6 6" />
      )}
    </svg>
  );
}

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
 * Compact month switcher: tidy previous / next controls around the month and
 * year selects, with a "היום" shortcut that appears only when another month is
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
    <div className="flex items-center gap-1 sm:gap-1.5">
      <div
        className="flex h-9 items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-0.5 shadow-sm sm:h-10 sm:px-1 dark:border-slate-700 dark:bg-slate-900"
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
          <Chevron direction="right" />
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

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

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
          <Chevron direction="left" />
        </button>
      </div>

      {month !== currentMonth && (
        <button
          type="button"
          onClick={() => onChange(currentMonth)}
          title="חזרה לחודש הנוכחי"
          className="h-9 shrink-0 rounded-xl border border-slate-200 bg-white px-2 text-[11px] font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 sm:h-10 sm:px-3 sm:text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-200 dark:hover:bg-slate-800"
        >
          היום
        </button>
      )}
    </div>
  );
}
