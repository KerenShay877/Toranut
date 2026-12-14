const WEEKDAY_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
const WEEKDAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

export const HEBREW_MONTHS = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
];

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local date (no UTC shift) from a YYYY-MM-DD string. */
export function parseDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

export function formatDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayKey(): string {
  return formatDate(new Date());
}

export function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function addMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(year ?? 1970, (monthNumber ?? 1) - 1 + delta, 1);
  return toMonthKey(date);
}

export function getMonthDates(month: string): string[] {
  const [year, monthNumber] = month.split('-').map(Number);
  const daysInMonth = new Date(year ?? 1970, monthNumber ?? 1, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, index) => `${month}-${pad2(index + 1)}`);
}

export function lastDayOfMonth(month: string): string {
  const dates = getMonthDates(month);
  return dates[dates.length - 1] ?? `${month}-28`;
}

export function shiftDate(date: string, delta: number): string {
  const parsed = parseDate(date);
  parsed.setDate(parsed.getDate() + delta);
  return formatDate(parsed);
}

/** All dates from start to end, inclusive. */
export function eachDate(start: string, end: string): string[] {
  const dates: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 400) {
    dates.push(cursor);
    cursor = shiftDate(cursor, 1);
    guard += 1;
  }
  return dates;
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(date: string): number {
  return parseDate(date).getDay();
}

/** Israeli weekend: Friday and Saturday. */
export function isWeekendDate(date: string): boolean {
  const day = weekdayOf(date);
  return day === 5 || day === 6;
}

export function weekdayLetter(date: string): string {
  return WEEKDAY_LETTERS[weekdayOf(date)] ?? '';
}

export function weekdayName(date: string): string {
  return WEEKDAY_NAMES[weekdayOf(date)] ?? '';
}

export function weekdayNameByIndex(index: number): string {
  return WEEKDAY_NAMES[((index % 7) + 7) % 7] ?? '';
}

/** 03/12 */
export function formatShortDate(date: string): string {
  const parsed = parseDate(date);
  return `${pad2(parsed.getDate())}/${pad2(parsed.getMonth() + 1)}`;
}

export function formatHebrewDate(date: string): string {
  return `יום ${weekdayLetter(date)}׳, ${formatShortDate(date)}`;
}

export function formatDateRange(start: string, end?: string): string {
  if (!end || end === start) return formatHebrewDate(start);
  return `${formatShortDate(start)}–${formatShortDate(end)}`;
}

export function formatHebrewMonth(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const name = HEBREW_MONTHS[(monthNumber ?? 1) - 1] ?? '';
  return `${name} ${year ?? ''}`.trim();
}

/** Number of whole days between two YYYY-MM-DD dates. */
export function daysBetween(from: string, to: string): number {
  const diff = parseDate(to).getTime() - parseDate(from).getTime();
  return Math.round(diff / 86_400_000);
}
