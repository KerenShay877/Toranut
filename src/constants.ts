import type {
  AppData,
  DutyColor,
  DutyType,
  ExemptionTag,
} from './types';
import { lastDayOfMonth, toMonthKey } from './lib/dates';

export const STORAGE_KEY = 'toranut.data.v1';
export const DATA_VERSION = 12;

/**
 * הגנ"ש (settlement defense) is scheduled by its own scheduler, apart from the
 * regular duties, and never appears in soldier preferences.
 */
export const GUARD_DUTY_ID = 'guard';

/** Reinforcement bunker duties from the מַחְ״א unit. */
export const MAHA_MORNING_DUTY_ID = 'bunker-morning-maha';
export const MAHA_NIGHT_DUTY_ID = 'bunker-night-maha';

/**
 * Duty hours fixed by RULES.md, used by the migration below so existing data
 * picks up the rules file without losing custom edits.
 */
export const RULE_HOURS: Record<string, { start: string; end: string }> = {
  kitchen: { start: '10:00', end: '15:00' },
  rsm: { start: '08:00', end: '16:00' },
  'bunker-morning': { start: '07:30', end: '20:00' },
  'bunker-night': { start: '19:30', end: '08:00' },
  escort: { start: '07:00', end: '19:00' },
  guard: { start: '00:00', end: '23:59' },
};

/** Hours used before RULES.md was applied, so old data can be migrated safely. */
export const LEGACY_HOURS: Record<string, { start: string; end: string }> = {
  kitchen: { start: '06:00', end: '14:00' },
  rsm: { start: '08:00', end: '17:00' },
  'bunker-morning': { start: '06:00', end: '14:00' },
  'bunker-night': { start: '22:00', end: '06:00' },
  escort: { start: '07:00', end: '19:00' },
  guard: { start: '19:00', end: '07:00' },
};

export interface ExemptionDefinition {
  id: ExemptionTag;
  labelHe: string;
  descriptionHe: string;
}

export const EXEMPTIONS: ExemptionDefinition[] = [
  { id: 'NO_GUARD', labelHe: 'פטור נשק והגנ"ש', descriptionHe: 'לא ניתן לשבץ להגנ"ש' },
  { id: 'NO_PHYSICAL', labelHe: 'פטור עבודה פיזית', descriptionHe: 'לא ניתן לשבץ לעבודה פיזית / תזונה' },
  { id: 'NO_NIGHT', labelHe: 'פטור לילה', descriptionHe: 'לא ניתן לשבץ לתורנויות לילה' },
  { id: 'ESCORT_ONLY', labelHe: 'ליווי קבלנים בלבד', descriptionHe: 'משובץ רק לליווי קבלנים' },
  { id: 'NO_KITCHEN', labelHe: 'פטור תזונה', descriptionHe: 'לא ניתן לשבץ לתורנות תזונה' },
];

export const EXEMPTION_LABELS: Record<ExemptionTag, string> = EXEMPTIONS.reduce(
  (acc, item) => ({ ...acc, [item.id]: item.labelHe }),
  {} as Record<ExemptionTag, string>,
);

export interface DutyColorStyle {
  labelHe: string;
  /** Small solid dot for legends and swatches. */
  dot: string;
  /** Calendar chip. */
  chip: string;
  /** Softer surface for cards and summaries. */
  soft: string;
  /** Selected swatch ring. */
  ring: string;
}

export const DUTY_COLORS: Record<DutyColor, DutyColorStyle> = {
  amber: {
    labelHe: 'ענבר',
    dot: 'bg-amber-500 dark:bg-amber-400',
    chip:
      'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-100 dark:hover:bg-amber-500/30',
    soft:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100',
    ring: 'ring-amber-400 dark:ring-amber-300',
  },
  sky: {
    labelHe: 'תכלת',
    dot: 'bg-sky-500 dark:bg-sky-400',
    chip:
      'border-sky-300 bg-sky-100 text-sky-900 hover:bg-sky-200 dark:border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-100 dark:hover:bg-sky-500/30',
    soft:
      'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-100',
    ring: 'ring-sky-400 dark:ring-sky-300',
  },
  emerald: {
    labelHe: 'ירוק',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    chip:
      'border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-100 dark:hover:bg-emerald-500/30',
    soft:
      'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-100',
    ring: 'ring-emerald-400 dark:ring-emerald-300',
  },
  indigo: {
    labelHe: 'כחול-סגול',
    dot: 'bg-indigo-500 dark:bg-indigo-400',
    chip:
      'border-indigo-300 bg-indigo-100 text-indigo-900 hover:bg-indigo-200 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-100 dark:hover:bg-indigo-500/30',
    soft:
      'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-100',
    ring: 'ring-indigo-400 dark:ring-indigo-300',
  },
  violet: {
    labelHe: 'סגול',
    dot: 'bg-violet-500 dark:bg-violet-400',
    chip:
      'border-violet-300 bg-violet-100 text-violet-900 hover:bg-violet-200 dark:border-violet-400/40 dark:bg-violet-500/20 dark:text-violet-100 dark:hover:bg-violet-500/30',
    soft:
      'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-400/30 dark:bg-violet-500/10 dark:text-violet-100',
    ring: 'ring-violet-400 dark:ring-violet-300',
  },
  rose: {
    labelHe: 'ורוד',
    dot: 'bg-rose-500 dark:bg-rose-400',
    chip:
      'border-rose-300 bg-rose-100 text-rose-900 hover:bg-rose-200 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-100 dark:hover:bg-rose-500/30',
    soft:
      'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-100',
    ring: 'ring-rose-400 dark:ring-rose-300',
  },
  teal: {
    labelHe: 'טורקיז',
    dot: 'bg-teal-500 dark:bg-teal-400',
    chip:
      'border-teal-300 bg-teal-100 text-teal-900 hover:bg-teal-200 dark:border-teal-400/40 dark:bg-teal-500/20 dark:text-teal-100 dark:hover:bg-teal-500/30',
    soft:
      'border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-400/30 dark:bg-teal-500/10 dark:text-teal-100',
    ring: 'ring-teal-400 dark:ring-teal-300',
  },
  slate: {
    labelHe: 'אפור',
    dot: 'bg-slate-500 dark:bg-slate-400',
    chip:
      'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-slate-500/50 dark:bg-slate-700/50 dark:text-slate-100 dark:hover:bg-slate-700',
    soft:
      'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-600/50 dark:bg-slate-800/60 dark:text-slate-100',
    ring: 'ring-slate-400 dark:ring-slate-300',
  },
};

export const DUTY_COLOR_IDS = Object.keys(DUTY_COLORS) as DutyColor[];

const NON_ESCORT: ExemptionTag[] = ['ESCORT_ONLY'];

export const DEFAULT_DUTY_TYPES: DutyType[] = [
  {
    id: 'kitchen',
    nameHe: 'תורנות תזונה',
    pointWeight: 2,
    isNightOrMultiDay: false,
    blockedByExemptions: [...NON_ESCORT, 'NO_PHYSICAL', 'NO_KITCHEN'],
    requiresValidRange: false,
    isActive: true,
    color: 'amber',
    detailsHe:
      '',
    defaultStartTime: '10:00',
    defaultEndTime: '15:00',
  },
  {
    id: 'rsm',
    nameHe: 'תורנות רס"ר',
    pointWeight: 2,
    isNightOrMultiDay: false,
    blockedByExemptions: [...NON_ESCORT],
    requiresValidRange: false,
    isActive: true,
    color: 'sky',
    detailsHe:
      '',
    defaultStartTime: '08:00',
    defaultEndTime: '16:00',
  },
  {
    id: 'bunker-morning',
    nameHe: 'רס"ר בור בוקר',
    pointWeight: 1,
    isNightOrMultiDay: false,
    blockedByExemptions: [...NON_ESCORT],
    requiresValidRange: false,
    isActive: true,
    color: 'emerald',
    detailsHe:
      '',
    defaultStartTime: '07:30',
    defaultEndTime: '20:00',
  },
  {
    id: 'bunker-night',
    nameHe: 'רס"ר בור לילה',
    pointWeight: 2,
    isNightOrMultiDay: true,
    blockedByExemptions: [...NON_ESCORT, 'NO_NIGHT'],
    requiresValidRange: false,
    isActive: true,
    color: 'indigo',
    detailsHe:
      '',
    defaultStartTime: '19:30',
    defaultEndTime: '08:00',
  },
  {
    id: MAHA_MORNING_DUTY_ID,
    nameHe: 'רס״ר בור בוקר 7:30-20:00 - תגבור ממח״א',
    pointWeight: 1,
    isNightOrMultiDay: false,
    blockedByExemptions: [...NON_ESCORT],
    requiresValidRange: false,
    isActive: true,
    color: 'teal',
    detailsHe: '',
    defaultStartTime: '07:30',
    defaultEndTime: '20:00',
  },
  {
    id: MAHA_NIGHT_DUTY_ID,
    nameHe: 'רס"ר בור לילה 19:30-8:00 - תגבור ממח״א',
    pointWeight: 2,
    isNightOrMultiDay: true,
    blockedByExemptions: [...NON_ESCORT, 'NO_NIGHT'],
    requiresValidRange: false,
    isActive: true,
    color: 'slate',
    detailsHe: '',
    defaultStartTime: '19:30',
    defaultEndTime: '08:00',
  },
  {
    id: 'escort',
    nameHe: 'ליווי קבלנים',
    pointWeight: 5,
    isNightOrMultiDay: false,
    blockedByExemptions: [],
    requiresValidRange: true,
    isActive: true,
    color: 'violet',
    detailsHe:
      '',
    defaultStartTime: '07:00',
    defaultEndTime: '19:00',
  },
  {
    id: GUARD_DUTY_ID,
    nameHe: 'הגנ"ש',
    pointWeight: 7,
    isNightOrMultiDay: true,
    blockedByExemptions: [...NON_ESCORT, 'NO_GUARD'],
    requiresValidRange: true,
    isActive: true,
    color: 'rose',
    detailsHe:
      '',
    defaultStartTime: '00:00',
    defaultEndTime: '23:59',
  },
];

export const DEFAULT_SETTINGS = {
  pointsBaseline: 0,
  enforceNoConsecutiveDays: true,
  // No credentials ship with the code. With a server the admin account is
  // created in Supabase; these fields stay empty and are never stored remotely.
  adminPersonalNumber: '',
  adminPassword: '',
  currentRole: 'guest' as const,
  currentSoldierId: null as string | null,
};

export function createDefaultData(): AppData {
  return {
    version: DATA_VERSION,
    soldiers: [],
    dutyTypes: DEFAULT_DUTY_TYPES.map((duty) => ({
      ...duty,
      blockedByExemptions: [...duty.blockedByExemptions],
    })),
    constraints: [],
    requirements: [],
    schedules: {},
    rangeEvents: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

/** Default grace period for a soldier joining now: the end of the current month. */
export function defaultGraceUntil(): string {
  return lastDayOfMonth(toMonthKey(new Date()));
}
