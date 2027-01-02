import type {
  AppData,
  Assignment,
  DutyRequirement,
  DutyType,
  MonthSchedule,
  MonthlyConstraint,
  PreferenceLevel,
  RequirementMode,
  RangeEvent,
  Soldier,
  SoldierDocument,
  SoldierRequest,
  SoldierSubmission,
} from '../types';
import {
  DATA_VERSION,
  DEFAULT_DUTY_TYPES,
  DEFAULT_SETTINGS,
  DUTY_COLOR_IDS,
  GUARD_DUTY_ID,
  LEGACY_HOURS,
  MAHA_MORNING_DUTY_ID,
  MAHA_NIGHT_DUTY_ID,
  RULE_HOURS,
  STORAGE_KEY,
  createDefaultData,
  normalizeDutyColor,
} from '../constants';
import { MAX_DOCUMENTS_PER_REQUEST } from '../lib/documents';
import {
  SEEDED_NEW_SOLDIERS,
  SEED_CONSTRAINTS_CUTOFF,
  seededConstraintsForSoldier,
  seededServiceConditionFor,
} from '../lib/seedConstraints';
import {
  MAHA_FEB_REQUIREMENTS_2027_SEED,
  MAHA_REQUIREMENTS_2027_SEED,
  REQUIREMENTS_2027_SEED,
} from '../lib/seedRequirements';
import { isRemoteEnabled } from '../lib/supabase';
import { newId, normalizeSoldierName } from '../lib/utils';

/** Personal numbers for soldiers that predate accounts. */
const FIRST_GENERATED_PERSONAL_NUMBER = 6000001;

/**
 * RULES.md fixed the duty hours. On load, the old default hours are replaced by
 * the rule hours; hours the admin typed himself are left alone.
 */
function migrateLegacyHours(data: AppData, version: number): AppData {
  if (!(version > 0 && version < DATA_VERSION)) return data;

  const matchesLegacy = (dutyTypeId: string, start?: string, end?: string) => {
    const legacy = LEGACY_HOURS[dutyTypeId];
    if (!legacy || !RULE_HOURS[dutyTypeId]) return null;
    if (start !== legacy.start || end !== legacy.end) return null;
    return RULE_HOURS[dutyTypeId]!;
  };

  const dutyTypes = data.dutyTypes.map((duty) => {
    const rules = matchesLegacy(duty.id, duty.defaultStartTime, duty.defaultEndTime);
    return rules
      ? { ...duty, defaultStartTime: rules.start, defaultEndTime: rules.end }
      : duty;
  });

  const requirements = data.requirements.map((requirement) => {
    const rules = matchesLegacy(
      requirement.dutyTypeId,
      requirement.startTime,
      requirement.endTime,
    );
    return rules ? { ...requirement, startTime: rules.start, endTime: rules.end } : requirement;
  });

  const schedules = Object.fromEntries(
    Object.entries(data.schedules).map(([month, schedule]) => [
      month,
      {
        ...schedule,
        assignments: schedule.assignments.map((assignment) => {
          const rules = matchesLegacy(
            assignment.dutyTypeId,
            assignment.startTime,
            assignment.endTime,
          );
          return rules
            ? { ...assignment, startTime: rules.start, endTime: rules.end }
            : assignment;
        }),
      },
    ]),
  ) as AppData['schedules'];

  return { ...data, dutyTypes, requirements, schedules };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Version that introduced the monthly requirement model. */
const REQUIREMENTS_MODEL_VERSION = 3;

/** Version in which every soldier's balance restarted from zero. */
const POINTS_LEDGER_VERSION = 7;

/** Version that added the January and February 2027 duty requirements. */
const REQUIREMENTS_SEED_VERSION = 10;

/** Version that added the January/February 2027 constraints and missing soldier. */
const CONSTRAINT_SEED_VERSION = 11;

/** Version that added the מַחְ״א reinforcement duties and their January requirements. */
const MAHA_SEED_VERSION = 12;

/** Version that added the February 2027 מַחְ״א reinforcement requirements. */
const MAHA_FEB_SEED_VERSION = 13;

const MAHA_BASE_DUTY_IDS: Record<string, string> = {
  [MAHA_MORNING_DUTY_ID]: 'bunker-morning',
  [MAHA_NIGHT_DUTY_ID]: 'bunker-night',
};

const requirementSignature = (requirement: DutyRequirement): string =>
  [
    requirement.month,
    requirement.dutyTypeId,
    requirement.startDate,
    requirement.endDate,
    requirement.startTime,
    requirement.endTime,
    requirement.quota,
  ].join('|');

/**
 * Adds the January/February 2027 requirements once when an older document is
 * upgraded. Existing identical rows (or seeded ids) are kept untouched.
 */
function addSeededRequirements(
  requirements: DutyRequirement[],
  sourceVersion: number,
): DutyRequirement[] {
  if (!(sourceVersion > 0 && sourceVersion < REQUIREMENTS_SEED_VERSION)) return requirements;
  const existingIds = new Set(requirements.map((requirement) => requirement.id));
  const existingSignatures = new Set(requirements.map(requirementSignature));
  const additions = REQUIREMENTS_2027_SEED.filter(
    (requirement) =>
      !existingIds.has(requirement.id) &&
      !existingSignatures.has(requirementSignature(requirement)),
  ).map((requirement) => ({ ...requirement }));
  return additions.length > 0 ? [...requirements, ...additions] : requirements;
}

/**
 * Adds the two מַחְ״א reinforcement duty types once on older documents.
 * Existing duty types are never touched.
 */
function addMahaDutyTypes(dutyTypes: DutyType[], sourceVersion: number): DutyType[] {
  if (!(sourceVersion > 0 && sourceVersion < MAHA_SEED_VERSION)) return dutyTypes;
  const existing = new Map(dutyTypes.map((duty) => [duty.id, duty]));
  const additions = DEFAULT_DUTY_TYPES.filter(
    (duty) => MAHA_BASE_DUTY_IDS[duty.id] && !existing.has(duty.id),
  ).map((duty) => {
    const base = existing.get(MAHA_BASE_DUTY_IDS[duty.id]!);
    return {
      ...duty,
      pointWeight: base?.pointWeight ?? duty.pointWeight,
      isNightOrMultiDay: base?.isNightOrMultiDay ?? duty.isNightOrMultiDay,
      blockedByExemptions: base
        ? [...base.blockedByExemptions]
        : [...duty.blockedByExemptions],
    };
  });
  return additions.length > 0 ? [...dutyTypes, ...additions] : dutyTypes;
}

/** Adds the January 2027 מַחְ״א reinforcement requirements once. */
function addMahaRequirements(
  requirements: DutyRequirement[],
  sourceVersion: number,
): DutyRequirement[] {
  if (!(sourceVersion > 0 && sourceVersion < MAHA_SEED_VERSION)) return requirements;
  const existingIds = new Set(requirements.map((requirement) => requirement.id));
  const existingSignatures = new Set(requirements.map(requirementSignature));
  const additions = MAHA_REQUIREMENTS_2027_SEED.filter(
    (requirement) =>
      !existingIds.has(requirement.id) &&
      !existingSignatures.has(requirementSignature(requirement)),
  ).map((requirement) => ({ ...requirement }));
  return additions.length > 0 ? [...requirements, ...additions] : requirements;
}

/** Adds the February 2027 מַחְ״א reinforcement requirements once. */
function addMahaFebruaryRequirements(
  requirements: DutyRequirement[],
  sourceVersion: number,
): DutyRequirement[] {
  if (!(sourceVersion > 0 && sourceVersion < MAHA_FEB_SEED_VERSION)) return requirements;
  const existingIds = new Set(requirements.map((requirement) => requirement.id));
  const existingSignatures = new Set(requirements.map(requirementSignature));
  const additions = MAHA_FEB_REQUIREMENTS_2027_SEED.filter(
    (requirement) =>
      !existingIds.has(requirement.id) &&
      !existingSignatures.has(requirementSignature(requirement)),
  ).map((requirement) => ({ ...requirement }));
  return additions.length > 0 ? [...requirements, ...additions] : requirements;
}

/**
 * Adds the soldiers and service-condition notes that came with the January/
 * February 2027 constraints list. Runs once on documents older than v11.
 */
function addSeededRosterDetails(soldiers: Soldier[], sourceVersion: number): Soldier[] {
  if (!(sourceVersion > 0 && sourceVersion < CONSTRAINT_SEED_VERSION)) return soldiers;

  const knownNames = new Set(soldiers.map((soldier) => normalizeSoldierName(soldier.fullName)));
  const additions: Soldier[] = [];
  for (const seed of SEEDED_NEW_SOLDIERS) {
    if (knownNames.has(normalizeSoldierName(seed.fullName))) continue;
    additions.push({
      id: seed.id,
      fullName: seed.fullName,
      isActive: true,
      points: DEFAULT_SETTINGS.pointsBaseline,
      personalNumber: '',
      password: '',
      hasValidRange: false,
      exemptions: [],
      exemptionRequest: { text: '', documents: [], updatedAt: null },
      serviceRequest: { text: '', documents: [], updatedAt: null },
      serviceConditions: '',
      preferences: {},
      createdAt: seed.createdAt,
      graceUntil: null,
    });
    knownNames.add(normalizeSoldierName(seed.fullName));
  }

  return [...soldiers, ...additions].map((soldier) => {
    const note = seededServiceConditionFor(soldier.fullName);
    if (!note) return soldier;
    const current = soldier.serviceConditions.trim();
    if (current.includes(note)) return soldier;
    return {
      ...soldier,
      serviceConditions: current ? `${current}\n${note}` : note,
    };
  });
}

/**
 * One-time local-mode merge of the seeded constraints. In server mode the
 * constraints belong to `soldier_submissions`, so they are merged per viewer
 * in `applySeededConstraints` instead of being written into the shared doc.
 */
function addLocalSeededConstraints(
  constraints: MonthlyConstraint[],
  soldiers: Soldier[],
  sourceVersion: number,
): MonthlyConstraint[] {
  if (isRemoteEnabled) return constraints;
  if (!(sourceVersion > 0 && sourceVersion < CONSTRAINT_SEED_VERSION)) return constraints;

  const result = [...constraints];
  const seen = new Set(constraints.map((item) => `${item.soldierId}|${item.date}`));
  for (const soldier of soldiers) {
    for (const seed of seededConstraintsForSoldier(soldier.fullName)) {
      const key = `${soldier.id}|${seed.date}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ ...seed, soldierId: soldier.id });
    }
  }
  return result;
}

/**
 * One-time reset of the points ledger: old balances and month approvals are
 * cleared so the admin can approve every month again from the new approval
 * screen.
 */
function resetPointsLedger(data: AppData, version: number): AppData {
  if (!(version > 0 && version < POINTS_LEDGER_VERSION)) return data;
  return {
    ...data,
    soldiers: data.soldiers.map((soldier) => ({
      ...soldier,
      points: data.settings.pointsBaseline,
    })),
    schedules: Object.fromEntries(
      Object.entries(data.schedules).map(([month, schedule]) => [
        month,
        { ...schedule, committed: false, committedAt: null, committedPoints: {} },
      ]),
    ) as AppData['schedules'],
  };
}

const isDate = (value: unknown): value is string =>
  typeof value === 'string' && DATE_RE.test(value);

const isMonth = (value: unknown): value is string =>
  typeof value === 'string' && MONTH_RE.test(value);

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && TIME_RE.test(value);

function normalizeDocument(input: Partial<SoldierDocument>): SoldierDocument | null {
  const dataUrl =
    typeof input.dataUrl === 'string' && input.dataUrl.startsWith('data:')
      ? input.dataUrl
      : undefined;
  const storagePath =
    typeof input.storagePath === 'string' && input.storagePath ? input.storagePath : undefined;
  if (!dataUrl && !storagePath) return null;

  const document: SoldierDocument = {
    id: typeof input.id === 'string' && input.id ? input.id : newId('doc'),
    name: typeof input.name === 'string' && input.name ? input.name : 'מסמך',
    mime: typeof input.mime === 'string' ? input.mime : 'application/octet-stream',
    size:
      typeof input.size === 'number' && Number.isFinite(input.size)
        ? input.size
        : Math.round((dataUrl?.length ?? 0) * 0.75),
    uploadedAt:
      typeof input.uploadedAt === 'string' ? input.uploadedAt : new Date().toISOString(),
  };
  if (dataUrl) document.dataUrl = dataUrl;
  if (storagePath) document.storagePath = storagePath;
  return document;
}

function normalizeRequest(input: unknown): SoldierRequest {
  const raw = input && typeof input === 'object' ? (input as Partial<SoldierRequest>) : {};
  const documents = Array.isArray(raw.documents)
    ? raw.documents
        .map((document) => normalizeDocument(document as Partial<SoldierDocument>))
        .filter((document): document is SoldierDocument => Boolean(document))
        .slice(0, MAX_DOCUMENTS_PER_REQUEST)
    : [];
  return {
    text: typeof raw.text === 'string' ? raw.text : '',
    documents,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

/** Preferences never cover הגנ"ש: it has its own scheduling process. */
function normalizePreferences(input: unknown): Record<string, PreferenceLevel> {
  if (!input || typeof input !== 'object') return {};
  const result: Record<string, PreferenceLevel> = {};
  for (const [dutyTypeId, value] of Object.entries(input as Record<string, unknown>)) {
    if (dutyTypeId === GUARD_DUTY_ID) continue;
    if (value === 'prefer' || value === 'avoid') result[dutyTypeId] = value;
  }
  return result;
}

function normalizeSoldier(input: Partial<Soldier>): Soldier {  return {
    id: typeof input.id === 'string' && input.id ? input.id : newId('soldier'),
    fullName: typeof input.fullName === 'string' ? input.fullName : 'חייל ללא שם',
    isActive: input.isActive !== false,
    points: typeof input.points === 'number' && Number.isFinite(input.points) ? input.points : 0,
    personalNumber:
      typeof input.personalNumber === 'string'
        ? input.personalNumber.replace(/\D/g, '')
        : '',
    // On the shared server Supabase Auth owns the passwords. Keeping a copy in
    // the shared document would expose it to every signed-in soldier.
    password: isRemoteEnabled ? '' : typeof input.password === 'string' ? input.password : '',
    hasValidRange: input.hasValidRange === true,
    exemptions: Array.isArray(input.exemptions) ? input.exemptions : [],
    exemptionRequest: normalizeRequest(input.exemptionRequest),
    serviceRequest: normalizeRequest(input.serviceRequest),
    serviceConditions:
      typeof input.serviceConditions === 'string' ? input.serviceConditions : '',
    preferences: normalizePreferences(input.preferences),
    createdAt: typeof input.createdAt === 'string' ? input.createdAt : new Date().toISOString(),
    graceUntil: isDate(input.graceUntil) ? input.graceUntil : null,
  };
}

function normalizeDuty(input: Partial<DutyType>, index: number): DutyType {
  const id = typeof input.id === 'string' && input.id ? input.id : newId('duty');
  const fallback = DEFAULT_DUTY_TYPES.find((duty) => duty.id === id);
  const color = normalizeDutyColor(
    input.color,
    fallback?.color ?? DUTY_COLOR_IDS[index % DUTY_COLOR_IDS.length]!,
  );

  return {
    id,
    nameHe:
      typeof input.nameHe === 'string' && input.nameHe ? input.nameHe : `תורנות ${index + 1}`,
    pointWeight:
      typeof input.pointWeight === 'number' && Number.isFinite(input.pointWeight)
        ? input.pointWeight
        : (fallback?.pointWeight ?? 1),
    isNightOrMultiDay: input.isNightOrMultiDay === true,
    blockedByExemptions: Array.isArray(input.blockedByExemptions)
      ? input.blockedByExemptions
      : [],
    requiresValidRange:
      typeof input.requiresValidRange === 'boolean'
        ? input.requiresValidRange
        : (fallback?.requiresValidRange ?? false),
    isActive: input.isActive !== false,
    color,
    detailsHe:
      typeof input.detailsHe === 'string' ? input.detailsHe : (fallback?.detailsHe ?? ''),
    defaultStartTime: isTime(input.defaultStartTime)
      ? input.defaultStartTime
      : (fallback?.defaultStartTime ?? '08:00'),
    defaultEndTime: isTime(input.defaultEndTime)
      ? input.defaultEndTime
      : (fallback?.defaultEndTime ?? '17:00'),
  };
}

function normalizeConstraint(input: Partial<MonthlyConstraint>): MonthlyConstraint | null {
  if (!isDate(input.date) || typeof input.soldierId !== 'string') return null;
  const month = isMonth(input.month) ? input.month : input.date.slice(0, 7);
  const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 200) : '';
  return {
    month,
    soldierId: input.soldierId,
    date: input.date,
    ...(reason ? { reason } : {}),
  };
}

function normalizeRequirement(
  input: Partial<DutyRequirement>,
  defaultMonth: string,
): DutyRequirement | null {
  if (!isDate(input.startDate) || typeof input.dutyTypeId !== 'string') return null;
  const month = isMonth(input.month) ? input.month : (defaultMonth || input.startDate.slice(0, 7));
  const endDate = isDate(input.endDate) && input.endDate >= input.startDate
    ? input.endDate
    : input.startDate;
  const mode: RequirementMode = input.mode === 'block' ? 'block' : 'daily';
  const quota = Number(input.quota ?? 1);

  return {
    id: typeof input.id === 'string' && input.id ? input.id : newId('requirement'),
    month,
    dutyTypeId: input.dutyTypeId,
    mode,
    startDate: input.startDate,
    endDate,
    startTime: isTime(input.startTime) ? input.startTime : '08:00',
    endTime: isTime(input.endTime) ? input.endTime : '17:00',
    quota: Number.isFinite(quota) ? Math.max(1, Math.min(20, Math.floor(quota))) : 1,
    note: typeof input.note === 'string' ? input.note : undefined,
  };
}

function normalizeAssignment(input: Partial<Assignment>, month: string): Assignment | null {
  if (!isDate(input.date) || typeof input.dutyTypeId !== 'string') return null;
  const endDate =
    isDate(input.endDate) && input.endDate >= input.date ? input.endDate : undefined;
  return {
    id: typeof input.id === 'string' && input.id ? input.id : newId('assignment'),
    month,
    requirementId:
      typeof input.requirementId === 'string' ? input.requirementId : undefined,
    date: input.date,
    endDate,
    startTime: isTime(input.startTime) ? input.startTime : undefined,
    endTime: isTime(input.endTime) ? input.endTime : undefined,
    dutyTypeId: input.dutyTypeId,
    soldierId: typeof input.soldierId === 'string' ? input.soldierId : null,
    isManualOverride: input.isManualOverride === true,
    note: typeof input.note === 'string' ? input.note : undefined,
    wasCallUp: input.wasCallUp === true ? true : undefined,
  };
}

function normalizeRangeEvent(input: Partial<RangeEvent>): RangeEvent | null {
  const name =
    typeof input.nameHe === 'string' ? input.nameHe.trim().slice(0, 120) : '';
  if (!name || !isDate(input.startDate)) return null;
  const endDate =
    isDate(input.endDate) && input.endDate >= input.startDate
      ? input.endDate
      : input.startDate;
  return {
    id: typeof input.id === 'string' && input.id ? input.id : newId('range'),
    nameHe: name,
    kind: input.kind === 'training' ? 'training' : 'range',
    startDate: input.startDate,
    endDate,
    startTime: isTime(input.startTime) ? input.startTime : '08:00',
    endTime: isTime(input.endTime) ? input.endTime : '17:00',
    location: typeof input.location === 'string' ? input.location.trim().slice(0, 120) : '',
    detailsHe: typeof input.detailsHe === 'string' ? input.detailsHe.slice(0, 500) : '',
  };
}

function normalizeSchedule(input: Partial<MonthSchedule>, month: string): MonthSchedule {
  const assignments = Array.isArray(input.assignments)
    ? input.assignments
        .map((assignment) => normalizeAssignment(assignment, month))
        .filter((assignment): assignment is Assignment => Boolean(assignment))
    : [];
  const committedPoints: Record<string, number> = {};
  if (input.committedPoints && typeof input.committedPoints === 'object') {
    for (const [soldierId, points] of Object.entries(input.committedPoints)) {
      if (typeof points === 'number' && Number.isFinite(points)) {
        committedPoints[soldierId] = points;
      }
    }
  }
  return {
    month,
    assignments,
    generatedAt: typeof input.generatedAt === 'string' ? input.generatedAt : null,
    placementApproved: input.placementApproved === true,
    committed: input.committed === true,
    committedAt: typeof input.committedAt === 'string' ? input.committedAt : null,
    committedPoints,
  };
}

export function normalizeData(input: unknown): AppData {
  const fallback = createDefaultData();
  if (!input || typeof input !== 'object') return fallback;

  const raw = input as Partial<AppData>;
  const sourceVersion = typeof raw.version === 'number' ? raw.version : 0;

  const soldiers = Array.isArray(raw.soldiers)
    ? (raw.soldiers as Partial<Soldier>[]).map(normalizeSoldier)
    : [];

  const dutyTypes: DutyType[] = addMahaDutyTypes(
    Array.isArray(raw.dutyTypes)
      ? (raw.dutyTypes as Partial<DutyType>[]).map(normalizeDuty)
      : fallback.dutyTypes,
    sourceVersion,
  );

  const seen = new Set<string>();
  const constraints: MonthlyConstraint[] = [];
  if (Array.isArray(raw.constraints)) {
    for (const item of raw.constraints as Partial<MonthlyConstraint>[]) {
      const constraint = normalizeConstraint(item);
      if (!constraint) continue;
      const key = `${constraint.soldierId}|${constraint.date}`;
      if (seen.has(key)) continue;
      seen.add(key);
      constraints.push(constraint);
    }
  }

  const requirements: DutyRequirement[] = [];
  if (Array.isArray(raw.requirements)) {
    for (const item of raw.requirements as Partial<DutyRequirement>[]) {
      const requirement = normalizeRequirement(item, '');
      if (requirement) requirements.push(requirement);
    }
  }
  const seededRequirements = addMahaFebruaryRequirements(
    addMahaRequirements(addSeededRequirements(requirements, sourceVersion), sourceVersion),
    sourceVersion,
  );

  const rangeEvents: RangeEvent[] = [];
  if (Array.isArray(raw.rangeEvents)) {
    for (const item of raw.rangeEvents as Partial<RangeEvent>[]) {
      const event = normalizeRangeEvent(item);
      if (event) rangeEvents.push(event);
    }
  }
  rangeEvents.sort((a, b) => a.startDate.localeCompare(b.startDate));

  const schedules: Record<string, MonthSchedule> = {};
  if (raw.schedules && typeof raw.schedules === 'object') {
    for (const [key, value] of Object.entries(raw.schedules)) {
      if (!isMonth(key) || !value || typeof value !== 'object') continue;
      const schedule = normalizeSchedule(value as Partial<MonthSchedule>, key);
      // Schedules generated before the requirement model do not match it. Drop
      // them, but keep committed months (their points are already counted).
      if (sourceVersion < REQUIREMENTS_MODEL_VERSION && !schedule.committed) continue;
      schedules[key] = schedule;
    }
  }

  const rawSettings =
    raw.settings && typeof raw.settings === 'object'
      ? (raw.settings as Partial<AppData['settings']>)
      : {};
  const adminDigits = String(rawSettings.adminPersonalNumber ?? '').replace(/\D/g, '');

  const soldiersWithDetails = addSeededRosterDetails(soldiers, sourceVersion);
  const constraintsWithSeeds = addLocalSeededConstraints(
    constraints,
    soldiersWithDetails,
    sourceVersion,
  );

  // Accounts: every soldier gets a personal number and a password.
  const usedNumbers = new Set(soldiersWithDetails.map((soldier) => soldier.personalNumber));
  let nextNumber = FIRST_GENERATED_PERSONAL_NUMBER;
  const soldiersWithAccounts = soldiersWithDetails.map((soldier) => {
    let personalNumber = soldier.personalNumber;
    if (!personalNumber) {
      while (usedNumbers.has(String(nextNumber))) nextNumber += 1;
      personalNumber = String(nextNumber);
      usedNumbers.add(personalNumber);
      nextNumber += 1;
    }
    return {
      ...soldier,
      personalNumber,
      password: soldier.password || (isRemoteEnabled ? '' : personalNumber),
    };
  });

  const requestedRole =
    rawSettings.currentRole === 'admin' || rawSettings.currentRole === 'soldier'
      ? rawSettings.currentRole
      : 'guest';
  const requestedSoldierId =
    typeof rawSettings.currentSoldierId === 'string' ? rawSettings.currentSoldierId : null;
  const currentSoldierId =
    requestedRole === 'soldier' &&
    requestedSoldierId &&
    soldiersWithAccounts.some((soldier) => soldier.id === requestedSoldierId)
      ? requestedSoldierId
      : null;

  // A build older than v6 shipped a default admin password in the source. Drop
  // it on upgrade so every installation keeps its own credentials only. On the
  // shared server the browser never holds a password at all.
  const adminPassword =
    !isRemoteEnabled && sourceVersion >= 6 && typeof rawSettings.adminPassword === 'string'
      ? rawSettings.adminPassword
      : '';

  return resetPointsLedger(
    migrateLegacyHours(
      {
        version: DATA_VERSION,
        soldiers: soldiersWithAccounts,
        dutyTypes,
        constraints: constraintsWithSeeds,
        requirements: seededRequirements,
        rangeEvents,
        schedules,
        settings: {
          pointsBaseline:
            typeof rawSettings.pointsBaseline === 'number' &&
            Number.isFinite(rawSettings.pointsBaseline)
              ? rawSettings.pointsBaseline
              : DEFAULT_SETTINGS.pointsBaseline,
          enforceNoConsecutiveDays:
            typeof rawSettings.enforceNoConsecutiveDays === 'boolean'
              ? rawSettings.enforceNoConsecutiveDays
              : DEFAULT_SETTINGS.enforceNoConsecutiveDays,
          adminPersonalNumber: adminDigits,
          adminPassword,
          currentRole: currentSoldierId
            ? 'soldier'
            : requestedRole === 'admin' && (isRemoteEnabled || adminPassword)
              ? 'admin'
              : 'guest',
          currentSoldierId,
        },
      },
      sourceVersion,
    ),
    sourceVersion,
  );
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultData();
    return normalizeData(JSON.parse(raw));
  } catch (error) {
    console.error('Failed to load saved data', error);
    return createDefaultData();
  }
}

/**
 * The local copy left in this browser, if it holds anything worth keeping.
 * Used once, when an admin signs in to a server that has no document yet, so a
 * roster that was typed before the server existed is not lost.
 */
export function loadLocalCacheForMigration(): AppData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const local = normalizeData(JSON.parse(raw));
    const hasData =
      local.soldiers.length > 0 ||
      local.requirements.length > 0 ||
      Object.keys(local.schedules).length > 0;
    return hasData ? local : null;
  } catch {
    return null;
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error('Failed to save data', error);
  }
}

export function downloadJsonBackup(data: AppData): void {
  const stamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `toranut-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function importJsonFile(file: File): Promise<AppData> {
  const text = await file.text();
  const parsed: unknown = JSON.parse(text);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (!Array.isArray((parsed as AppData).soldiers) &&
      !Array.isArray((parsed as AppData).dutyTypes))
  ) {
    throw new Error('Invalid backup file');
  }
  return normalizeData(parsed);
}

/* ------------------------------------------------------------------------- */
/* Shared server helpers (Supabase). Every function here is pure: they only   */
/* reshape data. Network calls live in `remoteService.ts`.                    */
/* ------------------------------------------------------------------------- */

/**
 * The document that lives in `app_state` is readable by every signed-in user.
 * It therefore carries the roster and the schedule, never a password, an admin
 * credential, a soldier's request, attached documents or constraint reasons.
 * Those belong to `soldier_submissions`, where Row Level Security limits each
 * soldier to his own row.
 */
export function stripForSharedState(data: AppData): AppData {
  return {
    version: DATA_VERSION,
    soldiers: data.soldiers.map((soldier) => ({
      ...soldier,
      password: '',
      exemptionRequest: { text: '', documents: [], updatedAt: null },
      serviceRequest: { text: '', documents: [], updatedAt: null },
    })),
    dutyTypes: data.dutyTypes,
    constraints: [],
    requirements: data.requirements,
    rangeEvents: data.rangeEvents,
    schedules: data.schedules,
    settings: {
      ...data.settings,
      adminPersonalNumber: '',
      adminPassword: '',
      currentRole: 'guest',
      currentSoldierId: null,
    },
  };
}

/** Removes admin-only board marks before data reaches a soldier or guest UI. */
export function stripAdminScheduleMarks(data: AppData): AppData {
  const hasMark = Object.values(data.schedules).some((schedule) =>
    schedule.assignments.some((assignment) => assignment.wasCallUp === true),
  );
  if (!hasMark) return data;

  const schedules = Object.fromEntries(
    Object.entries(data.schedules).map(([month, schedule]) => [
      month,
      {
        ...schedule,
        assignments: schedule.assignments.map((assignment) => {
          if (assignment.wasCallUp !== true) return assignment;
          const copy = { ...assignment };
          delete copy.wasCallUp;
          return copy;
        }),
      },
    ]),
  ) as AppData['schedules'];

  return { ...data, schedules };
}

/** One `soldier_submissions` row, already typed and validated. */
export interface SubmissionInput {
  soldierId: string;
  constraints: unknown;
  exemptionRequest: unknown;
  serviceRequest: unknown;
  updatedAt?: unknown;
}

export function normalizeSubmission(input: SubmissionInput): SoldierSubmission | null {
  if (!input || typeof input.soldierId !== 'string' || !input.soldierId) return null;
  const constraints: MonthlyConstraint[] = [];
  const seen = new Set<string>();
  if (Array.isArray(input.constraints)) {
    for (const item of input.constraints) {
      const constraint = normalizeConstraint(item as Partial<MonthlyConstraint>);
      if (!constraint || constraint.soldierId !== input.soldierId) continue;
      const key = `${constraint.month}|${constraint.date}`;
      if (seen.has(key)) continue;
      seen.add(key);
      constraints.push(constraint);
    }
  }
  return {
    soldierId: input.soldierId,
    constraints,
    exemptionRequest: normalizeRequest(input.exemptionRequest),
    serviceRequest: normalizeRequest(input.serviceRequest),
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : null,
  };
}

/**
 * Put the soldiers' own submissions back into the document the app works with.
 * An admin receives every row; a soldier receives only his own, which is
 * exactly what his area needs.
 */
export function mergeSubmissions(data: AppData, submissions: SoldierSubmission[]): AppData {
  if (submissions.length === 0) return data;
  const bySoldier = new Map(submissions.map((item) => [item.soldierId, item]));
  const soldiers = data.soldiers.map((soldier) => {
    const submission = bySoldier.get(soldier.id);
    if (!submission) return soldier;
    return {
      ...soldier,
      exemptionRequest: submission.exemptionRequest,
      serviceRequest: submission.serviceRequest,
    };
  });
  const constraints = submissions.flatMap((item) => item.constraints);
  return { ...data, soldiers, constraints };
}

export interface ConstraintSeedViewer {
  role: 'admin' | 'soldier';
  soldierId?: string | null;
  personalNumber?: string;
}

/**
 * Merges the admin-entered January/February 2027 constraints into the viewer's
 * copy without ever putting other soldiers' constraints in a soldier's data.
 * A submission row updated after the seed cutoff is treated as authoritative,
 * so a soldier's later edits (including removals) are preserved.
 */
export function applySeededConstraints(
  data: AppData,
  submissions: SoldierSubmission[],
  viewer: ConstraintSeedViewer | null,
): AppData {
  if (!viewer) return data;
  const allowedIds = new Set<string>();
  if (viewer.role === 'admin') {
    for (const soldier of data.soldiers) allowedIds.add(soldier.id);
  } else {
    const soldierId =
      viewer.soldierId ??
      data.soldiers.find((soldier) => soldier.personalNumber === viewer.personalNumber)?.id ??
      null;
    if (soldierId) allowedIds.add(soldierId);
  }

  const submissionBySoldier = new Map(submissions.map((item) => [item.soldierId, item]));
  const constraints: MonthlyConstraint[] = [];

  for (const soldier of data.soldiers) {
    if (!allowedIds.has(soldier.id)) continue;
    const submission = submissionBySoldier.get(soldier.id);
    const updatedAt = submission?.updatedAt ?? null;
    const includeSeeds = !submission || !updatedAt || updatedAt < SEED_CONSTRAINTS_CUTOFF;
    const byDate = new Map<string, MonthlyConstraint>();
    for (const constraint of data.constraints) {
      if (constraint.soldierId === soldier.id) byDate.set(constraint.date, constraint);
    }
    if (includeSeeds) {
      for (const seed of seededConstraintsForSoldier(soldier.fullName)) {
        if (!byDate.has(seed.date)) {
          byDate.set(seed.date, { ...seed, soldierId: soldier.id });
        }
      }
    }
    constraints.push(...byDate.values());
  }

  return { ...data, constraints };
}

