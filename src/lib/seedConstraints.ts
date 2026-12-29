import { eachDate, getMonthDates, weekdayOf } from './dates';
import { normalizeSoldierName } from './utils';

export interface SeededConstraint {
  month: string;
  date: string;
  reason: string;
}

export interface SeededSoldier {
  id: string;
  fullName: string;
  createdAt: string;
}

/** Deploy cutoff: submissions updated after this already carry soldier edits. */
export const SEED_CONSTRAINTS_CUTOFF = '2026-12-29T00:00:00.000Z';

/** Soldiers that appeared in the constraints list but were missing from the roster. */
export const SEEDED_NEW_SOLDIERS: SeededSoldier[] = [
  {
    id: 'soldier_0f6e2b8a-4c1d-4a7e-9b3f-1d2c3e4f5a6b',
    fullName: 'עומר מונסטרסקי',
    createdAt: '2026-12-29T00:00:00.000Z',
  },
];

const SEED_MONTHS = ['2027-01', '2027-02'];

const allSeedDates = (): string[] => SEED_MONTHS.flatMap((month) => getMonthDates(month));

const weekdayDates = (...weekdays: number[]): string[] =>
  allSeedDates().filter((date) => weekdays.includes(weekdayOf(date)));

const constraintsByName = new Map<string, Map<string, string>>();

const OMER_ZIS_ALIASES = new Set([
  normalizeSoldierName('עומרי זיס'),
  normalizeSoldierName('עמרי זיס'),
]);

/**
 * The shared roster spells the name `עמרי זיס` while the constraints list used
 * `עומרי זיס`. Treat both spellings as the same soldier so the constraints and
 * notes still match whichever spelling is stored in the roster.
 */
function soldierNameKey(fullName: string): string {
  const key = normalizeSoldierName(fullName);
  return OMER_ZIS_ALIASES.has(key) ? normalizeSoldierName('עמרי זיס') : key;
}

function addConstraints(fullName: string, dates: string[], reason: string, overwrite = false) {
  const key = soldierNameKey(fullName);
  let byDate = constraintsByName.get(key);
  if (!byDate) {
    byDate = new Map();
    constraintsByName.set(key, byDate);
  }
  for (const date of dates) {
    if (overwrite || !byDate.has(date)) byDate.set(date, reason);
  }
}

// מארי פוצ'טר — course until 21.3.
addConstraints('מארי פוצ\'טר', allSeedDates(), 'קורס עד 21.3');

// עדן דבורקינד.
addConstraints(
  'עדן דבורקינד',
  ['2027-01-01', '2027-01-15', '2027-01-16', '2027-01-21', '2027-01-23'],
  'אילוץ',
);

// דניאל פרידמן שמש.
addConstraints('דניאל פרידמן שמש', ['2027-01-06', '2027-02-17'], 'אילוץ');

// ארבל נחשון — 22.3 is March, outside the January/February entry.
addConstraints(
  'ארבל נחשון',
  ['2027-01-05', '2027-01-19', '2027-01-21', '2027-02-19'],
  'אילוץ',
);

// עומרי זיס — 31.12 is December; the March flight dates are not final.
addConstraints('עומרי זיס', ['2027-01-21', '2027-02-23'], 'אילוץ');

// נעמה אלפסי.
addConstraints(
  'נעמה אלפסי',
  ['2027-01-01', '2027-01-02', '2027-01-08', '2027-01-26'],
  'אילוץ',
);

// נועם כהן.
addConstraints(
  'נועם כהן',
  ['2027-01-08', '2027-01-18', ...eachDate('2027-01-22', '2027-01-27')],
  'אילוץ',
);

// ניצן פרומין — surgery 25.1–6.2 inclusive.
addConstraints(
  'ניצן פרומין',
  [
    '2027-01-01',
    '2027-01-02',
    '2027-01-05',
    '2027-01-08',
    '2027-01-09',
    '2027-01-18',
    '2027-02-16',
    '2027-02-19',
  ],
  'אילוץ',
);
addConstraints('ניצן פרומין', eachDate('2027-01-25', '2027-02-06'), 'ניתוח', true);

// עומר מונסטרסקי — cannot reach Kirya on weekends.
addConstraints('עומר מונסטרסקי', weekdayDates(5, 6), 'לא זמינה בקריה בסופ״ש');
addConstraints('עומר מונסטרסקי', ['2027-01-14'], 'אילוץ אישי', true);
addConstraints('עומר מונסטרסקי', ['2027-01-21'], 'אירוע משפחתי', true);
addConstraints('עומר מונסטרסקי', ['2027-02-25'], 'אירוע אישי', true);

// נועה רוזן — not available Tuesdays and Fridays.
addConstraints('נועה רוזן', weekdayDates(2, 5), 'לא פנויה בימי שלישי ושישי');

// נועה רוזן — exams override the weekly unavailability.
for (const [start, end] of [
  ['2027-01-19', '2027-01-20'],
  ['2027-01-25', '2027-01-26'],
  ['2027-02-03', '2027-02-03'],
  ['2027-02-10', '2027-02-11'],
  ['2027-02-16', '2027-02-17'],
]) {
  addConstraints('נועה רוזן', eachDate(start!, end!), 'מבחנים באוניברסיטה', true);
}

// נועה רוזן — vacation abroad 20–28.2.
addConstraints('נועה רוזן', eachDate('2027-02-20', '2027-02-28'), 'חופשה בחו״ל', true);

// אייל זוסימן — courses on Tuesdays and Wednesdays (Tuesday evening is noted).
addConstraints('אייל זוסימן', weekdayDates(2, 3), 'קורסים (פנוי בשלישי בערב)');
addConstraints('אייל זוסימן', ['2027-01-13'], 'אילוץ', true);

const serviceConditionsByName = new Map<string, string>([
  [
    normalizeSoldierName('עומר מונסטרסקי'),
    'צפונית — מגיעה מהבית מאוחר בימים ראשון/אחרי חג/אחרי חופש, ויוצאת מוקדם בחמישי. ישנה בבית החייל במהלך השבוע; לא זמינה בקריה בסופ״ש.',
  ],
  [
    normalizeSoldierName('נועה רוזן'),
    'לא פנויה בימי שלישי ושישי, וכן בערבי שני וחמישי. מבקשת להתחשב בתאריכי המבחנים; עדיף לתת לה יותר תורנויות במרץ.',
  ],
  [
    normalizeSoldierName('אייל זוסימן'),
    'יום ראשון ניתן לשבץ לתורנות שמסתיימת עד 16:00; מעדיף לא תורנויות הקפצה. שלישי ורביעי בקורסים; פנוי בשלישי בערב.',
  ],
]);

/** Seeded January/February 2027 constraints for a soldier, matched by name. */
export function seededConstraintsForSoldier(fullName: string): SeededConstraint[] {
  const byDate = constraintsByName.get(soldierNameKey(fullName));
  if (!byDate) return [];
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, reason]) => ({
      month: date.slice(0, 7),
      date,
      reason,
    }));
}

/** Extra service-condition notes supplied with the constraints list. */
export function seededServiceConditionFor(fullName: string): string | null {
  return serviceConditionsByName.get(soldierNameKey(fullName)) ?? null;
}
