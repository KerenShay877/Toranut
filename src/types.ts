export type ExemptionTag =
  | 'NO_GUARD'
  | 'NO_PHYSICAL'
  | 'NO_NIGHT'
  | 'ESCORT_ONLY'
  | 'NO_KITCHEN';

export type PreferenceLevel = 'prefer' | 'avoid';

/**
 * A palette id (`amber`, `sky`, ...) or a custom hex color (`#RRGGBB`) chosen
 * from the color wheel.
 */
export type DutyColor = string;

export interface DutyType {
  id: string;
  nameHe: string;
  /** Fairness points granted for one assignment (a whole block for block duties). */
  pointWeight: number;
  /** Night duty or duty that occupies several days: adds rest rules. */
  isNightOrMultiDay: boolean;
  /** Exemptions that make a soldier ineligible for this duty. */
  blockedByExemptions: ExemptionTag[];
  /** Weapon-carrying duty: only soldiers with a valid shooting range may take it. */
  requiresValidRange: boolean;
  isActive: boolean;
  /** Calendar chip color. */
  color: DutyColor;
  /**
   * Free-text template shown in every duty card: location, equipment, who to
   * report to, contact. It describes the duty itself and does not change
   * between shifts; duty name, dates and hours do.
   */
  detailsHe: string;
  /** Default hours used when adding a monthly requirement for this duty. */
  defaultStartTime: string;
  defaultEndTime: string;
}

/** A file the soldier attached to an exemption / service-conditions request. */
export interface SoldierDocument {
  id: string;
  /** Original file name, e.g. `פטור-רופא.pdf`. */
  name: string;
  mime: string;
  /** Original size in bytes. */
  size: number;
  uploadedAt: string;
  /**
   * Base64 data URL. Used without a server, and for an older document that was
   * saved before the file moved to storage. Empty when `storagePath` is set.
   */
  dataUrl?: string;
  /**
   * Path inside the private `soldier-documents` bucket
   * (`<user_id>/<doc id>-<file name>`). The file itself never travels inside
   * the JSON document, so a 10MB scan does not get re-uploaded on every save.
   */
  storagePath?: string;
}

/**
 * A request a soldier files for the admin to review: free text plus documents.
 * The admin reads it and decides what to approve; the soldier never sets his
 * own exemptions or service conditions.
 */
export interface SoldierRequest {
  text: string;
  documents: SoldierDocument[];
  /** Last time the soldier saved the request, ISO string. */
  updatedAt: string | null;
}

export interface Soldier {
  id: string;
  fullName: string;
  isActive: boolean;
  points: number;
  /** Login username: the soldier's personal number (digits only). */
  personalNumber: string;
  /** Login password. Stored locally only; there is no server. */
  password: string;
  /** Whether the soldier's shooting range qualification is currently valid. */
  hasValidRange: boolean;
  exemptions: ExemptionTag[];
  /** What the soldier asks for; the admin sets `exemptions` after reviewing. */
  exemptionRequest: SoldierRequest;
  /** Service conditions (ת"ש) the soldier asks for, with documents. */
  serviceRequest: SoldierRequest;
  /** Service conditions (ת"ש) the admin approved, free text. */
  serviceConditions: string;
  /** dutyTypeId -> prefer / avoid */
  preferences: Record<string, PreferenceLevel>;
  createdAt: string;
  /**
   * Last day (YYYY-MM-DD, inclusive) of the soldier's grace period.
   * While the date has not passed, the soldier is listed in the "new soldiers"
   * tab and is only scheduled when no regular soldier is available.
   */
  graceUntil?: string | null;
}

/** A soldier is unavailable on this date (vacation, course, medical, ...). */
export interface MonthlyConstraint {
  month: string; // YYYY-MM
  soldierId: string;
  date: string; // YYYY-MM-DD
  /** Why the soldier marked this day, e.g. `חופשה בחו"ל`. */
  reason?: string;
}

/**
 * How a monthly requirement covers its date range.
 *  - `daily`: one slot per day (a soldier covers the same day only).
 *  - `block`: one slot for the whole range (escort / guard).
 */
export type RequirementMode = 'daily' | 'block';

/**
 * A duty that must be staffed during a month, entered by the admin.
 * Schedules are generated from this list only.
 */
export interface DutyRequirement {
  id: string;
  month: string; // YYYY-MM
  dutyTypeId: string;
  mode: RequirementMode;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD, inclusive
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  /** How many soldiers are needed per day (daily) or per block. */
  quota: number;
  note?: string;
}

export interface Assignment {
  id: string;
  month: string; // YYYY-MM
  /** Monthly requirement this slot was generated from. */
  requirementId?: string;
  date: string; // YYYY-MM-DD — first day of the block
  /** Last day of the block (inclusive). Undefined for single-day duties. */
  endDate?: string;
  /** Hours of this shift (copied from the requirement). */
  startTime?: string;
  endTime?: string;
  dutyTypeId: string;
  soldierId: string | null;
  isManualOverride: boolean;
  /** Set when a slot is intentionally left unassigned or uses a new soldier. */
  note?: string;
  /** Admin-only mark: this duty took place during a call-up (הקפצה). */
  wasCallUp?: boolean;
}

export interface MonthSchedule {
  month: string;
  assignments: Assignment[];
  generatedAt: string | null;
  /** Placement approved from the monthly requirements page. */
  placementApproved: boolean;
  committed: boolean;
  committedAt: string | null;
  /** Snapshot of points added on commit, so it can be undone exactly. */
  committedPoints: Record<string, number>;
}

export type UserRole = 'admin' | 'soldier' | 'guest';

/**
 * מטווח / אימון — one event the admin publishes for the whole unit. It is
 * information only: it does not take part in the scheduler and does not grant
 * points.
 */
export interface RangeEvent {
  id: string;
  /** Free text, e.g. `מטווח חי״ר` or `אימון כושר קרבי`. */
  nameHe: string;
  kind: 'range' | 'training';
  startDate: string; // YYYY-MM-DD
  /** Last day, inclusive. Equal to `startDate` for a single-day event. */
  endDate: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  location: string;
  detailsHe: string;
}

/**
 * What one soldier owns on the shared server (`soldier_submissions`): his own
 * constraints and requests. Nothing else writes to it, so a soldier can never
 * touch another soldier's data.
 */
export interface SoldierSubmission {
  soldierId: string;
  constraints: MonthlyConstraint[];
  exemptionRequest: SoldierRequest;
  serviceRequest: SoldierRequest;
  /** Server row timestamp, used to avoid re-adding constraints the soldier edited. */
  updatedAt?: string | null;
}

/** A login that exists on the shared server, mapped to its roster row. */
export interface SoldierAccount {
  userId: string;
  soldierId: string | null;
  personalNumber: string;
}

export interface Settings {
  pointsBaseline: number;
  enforceNoConsecutiveDays: boolean;
  /** Digits only. The admin username is `s` + this number (e.g. `s1234567`). */
  adminPersonalNumber: string;
  /**
   * Chosen by the admin on first run; stored only in this browser. The code
   * ships no default password.
   */
  adminPassword: string;
  /** Persisted on this device: full access, a soldier's personal area, or guest. */
  currentRole: UserRole;
  /** Soldier id when `currentRole === 'soldier'`. */
  currentSoldierId: string | null;
}

export interface AppData {
  version: number;
  soldiers: Soldier[];
  dutyTypes: DutyType[];
  constraints: MonthlyConstraint[];
  requirements: DutyRequirement[];
  schedules: Record<string, MonthSchedule>;
  /** Unit-wide ranges and training, entered by the admin. */
  rangeEvents: RangeEvent[];
  settings: Settings;
}
