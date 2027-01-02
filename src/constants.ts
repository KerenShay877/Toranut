import type { CSSProperties } from 'react';
import type {
  AppData,
  DutyColor,
  DutyType,
  ExemptionTag,
} from './types';
import { lastDayOfMonth, toMonthKey } from './lib/dates';

export const STORAGE_KEY = 'toranut.data.v1';
export const DATA_VERSION = 13;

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
  /** Representative color used by the color wheel and custom previews. */
  hex: string;
  /** Small solid dot for legends and swatches. */
  dot: string;
  /** Calendar chip. */
  chip: string;
  /** Softer surface for cards and summaries. */
  soft: string;
  /** Selected swatch ring. */
  ring: string;
  /** CSS variables for a custom hex color (undefined for presets). */
  vars?: CSSProperties;
}

export const DUTY_COLORS = {
  amber: {
    labelHe: 'ענבר',
    hex: '#F59E0B',
    dot: 'bg-amber-500 dark:bg-amber-400',
    chip:
      'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-100 dark:hover:bg-amber-500/30',
    soft:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100',
    ring: 'ring-amber-400 dark:ring-amber-300',
  },
  red: {
    labelHe: 'אדום',
    hex: '#EF4444',
    dot: 'bg-red-500 dark:bg-red-400',
    chip:
      'border-red-300 bg-red-100 text-red-900 hover:bg-red-200 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-100 dark:hover:bg-red-500/30',
    soft:
      'border-red-200 bg-red-50 text-red-900 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-100',
    ring: 'ring-red-400 dark:ring-red-300',
  },
  orange: {
    labelHe: 'כתום',
    hex: '#F97316',
    dot: 'bg-orange-500 dark:bg-orange-400',
    chip:
      'border-orange-300 bg-orange-100 text-orange-900 hover:bg-orange-200 dark:border-orange-400/40 dark:bg-orange-500/20 dark:text-orange-100 dark:hover:bg-orange-500/30',
    soft:
      'border-orange-200 bg-orange-50 text-orange-900 dark:border-orange-400/30 dark:bg-orange-500/10 dark:text-orange-100',
    ring: 'ring-orange-400 dark:ring-orange-300',
  },
  yellow: {
    labelHe: 'צהוב',
    hex: '#EAB308',
    dot: 'bg-yellow-400 dark:bg-yellow-300',
    chip:
      'border-yellow-300 bg-yellow-100 text-yellow-900 hover:bg-yellow-200 dark:border-yellow-400/40 dark:bg-yellow-500/20 dark:text-yellow-100 dark:hover:bg-yellow-500/30',
    soft:
      'border-yellow-200 bg-yellow-50 text-yellow-900 dark:border-yellow-400/30 dark:bg-yellow-500/10 dark:text-yellow-100',
    ring: 'ring-yellow-400 dark:ring-yellow-300',
  },
  lime: {
    labelHe: 'ליים',
    hex: '#84CC16',
    dot: 'bg-lime-500 dark:bg-lime-400',
    chip:
      'border-lime-300 bg-lime-100 text-lime-900 hover:bg-lime-200 dark:border-lime-400/40 dark:bg-lime-500/20 dark:text-lime-100 dark:hover:bg-lime-500/30',
    soft:
      'border-lime-200 bg-lime-50 text-lime-900 dark:border-lime-400/30 dark:bg-lime-500/10 dark:text-lime-100',
    ring: 'ring-lime-400 dark:ring-lime-300',
  },
  green: {
    labelHe: 'ירוק בהיר',
    hex: '#22C55E',
    dot: 'bg-green-500 dark:bg-green-400',
    chip:
      'border-green-300 bg-green-100 text-green-900 hover:bg-green-200 dark:border-green-400/40 dark:bg-green-500/20 dark:text-green-100 dark:hover:bg-green-500/30',
    soft:
      'border-green-200 bg-green-50 text-green-900 dark:border-green-400/30 dark:bg-green-500/10 dark:text-green-100',
    ring: 'ring-green-400 dark:ring-green-300',
  },
  emerald: {
    labelHe: 'ירוק',
    hex: '#10B981',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    chip:
      'border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-100 dark:hover:bg-emerald-500/30',
    soft:
      'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-100',
    ring: 'ring-emerald-400 dark:ring-emerald-300',
  },
  teal: {
    labelHe: 'טורקיז',
    hex: '#14B8A6',
    dot: 'bg-teal-500 dark:bg-teal-400',
    chip:
      'border-teal-300 bg-teal-100 text-teal-900 hover:bg-teal-200 dark:border-teal-400/40 dark:bg-teal-500/20 dark:text-teal-100 dark:hover:bg-teal-500/30',
    soft:
      'border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-400/30 dark:bg-teal-500/10 dark:text-teal-100',
    ring: 'ring-teal-400 dark:ring-teal-300',
  },
  cyan: {
    labelHe: 'ציאן',
    hex: '#06B6D4',
    dot: 'bg-cyan-500 dark:bg-cyan-400',
    chip:
      'border-cyan-300 bg-cyan-100 text-cyan-900 hover:bg-cyan-200 dark:border-cyan-400/40 dark:bg-cyan-500/20 dark:text-cyan-100 dark:hover:bg-cyan-500/30',
    soft:
      'border-cyan-200 bg-cyan-50 text-cyan-900 dark:border-cyan-400/30 dark:bg-cyan-500/10 dark:text-cyan-100',
    ring: 'ring-cyan-400 dark:ring-cyan-300',
  },
  sky: {
    labelHe: 'תכלת',
    hex: '#0EA5E9',
    dot: 'bg-sky-500 dark:bg-sky-400',
    chip:
      'border-sky-300 bg-sky-100 text-sky-900 hover:bg-sky-200 dark:border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-100 dark:hover:bg-sky-500/30',
    soft:
      'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-100',
    ring: 'ring-sky-400 dark:ring-sky-300',
  },
  blue: {
    labelHe: 'כחול',
    hex: '#3B82F6',
    dot: 'bg-blue-500 dark:bg-blue-400',
    chip:
      'border-blue-300 bg-blue-100 text-blue-900 hover:bg-blue-200 dark:border-blue-400/40 dark:bg-blue-500/20 dark:text-blue-100 dark:hover:bg-blue-500/30',
    soft:
      'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-400/30 dark:bg-blue-500/10 dark:text-blue-100',
    ring: 'ring-blue-400 dark:ring-blue-300',
  },
  indigo: {
    labelHe: 'כחול-סגול',
    hex: '#6366F1',
    dot: 'bg-indigo-500 dark:bg-indigo-400',
    chip:
      'border-indigo-300 bg-indigo-100 text-indigo-900 hover:bg-indigo-200 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-100 dark:hover:bg-indigo-500/30',
    soft:
      'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-100',
    ring: 'ring-indigo-400 dark:ring-indigo-300',
  },
  violet: {
    labelHe: 'סגול',
    hex: '#8B5CF6',
    dot: 'bg-violet-500 dark:bg-violet-400',
    chip:
      'border-violet-300 bg-violet-100 text-violet-900 hover:bg-violet-200 dark:border-violet-400/40 dark:bg-violet-500/20 dark:text-violet-100 dark:hover:bg-violet-500/30',
    soft:
      'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-400/30 dark:bg-violet-500/10 dark:text-violet-100',
    ring: 'ring-violet-400 dark:ring-violet-300',
  },
  purple: {
    labelHe: 'סגול עמוק',
    hex: '#A855F7',
    dot: 'bg-purple-500 dark:bg-purple-400',
    chip:
      'border-purple-300 bg-purple-100 text-purple-900 hover:bg-purple-200 dark:border-purple-400/40 dark:bg-purple-500/20 dark:text-purple-100 dark:hover:bg-purple-500/30',
    soft:
      'border-purple-200 bg-purple-50 text-purple-900 dark:border-purple-400/30 dark:bg-purple-500/10 dark:text-purple-100',
    ring: 'ring-purple-400 dark:ring-purple-300',
  },
  fuchsia: {
    labelHe: 'מג׳נטה',
    hex: '#D946EF',
    dot: 'bg-fuchsia-500 dark:bg-fuchsia-400',
    chip:
      'border-fuchsia-300 bg-fuchsia-100 text-fuchsia-900 hover:bg-fuchsia-200 dark:border-fuchsia-400/40 dark:bg-fuchsia-500/20 dark:text-fuchsia-100 dark:hover:bg-fuchsia-500/30',
    soft:
      'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-900 dark:border-fuchsia-400/30 dark:bg-fuchsia-500/10 dark:text-fuchsia-100',
    ring: 'ring-fuchsia-400 dark:ring-fuchsia-300',
  },
  pink: {
    labelHe: 'ורוד בהיר',
    hex: '#EC4899',
    dot: 'bg-pink-500 dark:bg-pink-400',
    chip:
      'border-pink-300 bg-pink-100 text-pink-900 hover:bg-pink-200 dark:border-pink-400/40 dark:bg-pink-500/20 dark:text-pink-100 dark:hover:bg-pink-500/30',
    soft:
      'border-pink-200 bg-pink-50 text-pink-900 dark:border-pink-400/30 dark:bg-pink-500/10 dark:text-pink-100',
    ring: 'ring-pink-400 dark:ring-pink-300',
  },
  rose: {
    labelHe: 'ורוד',
    hex: '#F43F5E',
    dot: 'bg-rose-500 dark:bg-rose-400',
    chip:
      'border-rose-300 bg-rose-100 text-rose-900 hover:bg-rose-200 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-100 dark:hover:bg-rose-500/30',
    soft:
      'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-100',
    ring: 'ring-rose-400 dark:ring-rose-300',
  },
  stone: {
    labelHe: 'אבן',
    hex: '#78716C',
    dot: 'bg-stone-500 dark:bg-stone-400',
    chip:
      'border-stone-300 bg-stone-100 text-stone-800 hover:bg-stone-200 dark:border-stone-500/50 dark:bg-stone-700/50 dark:text-stone-100 dark:hover:bg-stone-700',
    soft:
      'border-stone-200 bg-stone-50 text-stone-800 dark:border-stone-600/50 dark:bg-stone-800/60 dark:text-stone-100',
    ring: 'ring-stone-400 dark:ring-stone-300',
  },
  slate: {
    labelHe: 'אפור',
    hex: '#64748B',
    dot: 'bg-slate-500 dark:bg-slate-400',
    chip:
      'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-slate-500/50 dark:bg-slate-700/50 dark:text-slate-100 dark:hover:bg-slate-700',
    soft:
      'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-600/50 dark:bg-slate-800/60 dark:text-slate-100',
    ring: 'ring-slate-400 dark:ring-slate-300',
  },
} satisfies Record<string, DutyColorStyle>;

export type PresetDutyColor = keyof typeof DUTY_COLORS;

export const DUTY_COLOR_IDS = Object.keys(DUTY_COLORS) as PresetDutyColor[];

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : null;
}

export function normalizeDutyColor(value: unknown, fallback: DutyColor): DutyColor {
  if (typeof value !== 'string') return fallback;
  if ((DUTY_COLOR_IDS as string[]).includes(value)) return value;
  return normalizeHexColor(value) ?? fallback;
}

export function isCustomDutyColor(color: string): boolean {
  return normalizeHexColor(color) !== null;
}

/** Resolves either a palette id or a custom hex color into style tokens. */
export function getDutyColorStyle(color: DutyColor): DutyColorStyle {
  const preset = DUTY_COLORS[color as PresetDutyColor];
  if (preset) return preset;

  const hex = normalizeHexColor(color);
  if (hex) {
    return {
      labelHe: 'צבע מותאם',
      hex,
      dot: 'duty-dot-custom',
      chip: 'duty-chip-custom',
      soft: 'duty-soft-custom',
      ring: 'duty-ring-custom',
      vars: { '--duty-color': hex } as CSSProperties,
    };
  }

  return DUTY_COLORS.slate;
}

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
