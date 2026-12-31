import { MAHA_MORNING_DUTY_ID, MAHA_NIGHT_DUTY_ID } from '../constants';
import type { DutyRequirement, RequirementMode } from '../types';

interface SeedRow {
  month: '2027-01' | '2027-02';
  startDate: string;
  endDate?: string;
  dutyTypeId: string;
  startTime: string;
  endTime: string;
  mode?: RequirementMode;
  note?: string;
}

const SEED_ROWS: SeedRow[] = [
  // January 2027
  { month: '2027-01', startDate: '2027-01-02', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-01', startDate: '2027-01-03', dutyTypeId: 'rsm', startTime: '08:00', endTime: '16:00' },
  { month: '2027-01', startDate: '2027-01-04', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-01', startDate: '2027-01-05', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-01', startDate: '2027-01-06', dutyTypeId: 'kitchen', startTime: '10:00', endTime: '15:00' },
  { month: '2027-01', startDate: '2027-01-08', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-01', startDate: '2027-01-10', endDate: '2027-01-14', dutyTypeId: 'escort', startTime: '07:00', endTime: '19:00', mode: 'block', note: 'תדריך ביום רביעי טרם התורנות' },
  { month: '2027-01', startDate: '2027-01-11', dutyTypeId: 'kitchen', startTime: '10:00', endTime: '15:00' },
  { month: '2027-01', startDate: '2027-01-13', dutyTypeId: 'rsm', startTime: '08:00', endTime: '16:00' },
  { month: '2027-01', startDate: '2027-01-14', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-01', startDate: '2027-01-17', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-01', startDate: '2027-01-18', dutyTypeId: 'kitchen', startTime: '10:00', endTime: '15:00' },
  { month: '2027-01', startDate: '2027-01-19', dutyTypeId: 'rsm', startTime: '08:00', endTime: '16:00' },
  { month: '2027-01', startDate: '2027-01-20', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-01', startDate: '2027-01-21', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-01', startDate: '2027-01-22', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-01', startDate: '2027-01-24', endDate: '2027-01-28', dutyTypeId: 'escort', startTime: '07:00', endTime: '19:00', mode: 'block', note: 'תדריך ביום רביעי טרם התורנות' },
  { month: '2027-01', startDate: '2027-01-25', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-01', startDate: '2027-01-27', dutyTypeId: 'kitchen', startTime: '10:00', endTime: '15:00' },
  { month: '2027-01', startDate: '2027-01-28', dutyTypeId: 'rsm', startTime: '08:00', endTime: '16:00' },
  { month: '2027-01', startDate: '2027-01-30', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },

  // February 2027
  { month: '2027-02', startDate: '2027-02-01', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-02', startDate: '2027-02-02', dutyTypeId: 'kitchen', startTime: '10:00', endTime: '15:00' },
  { month: '2027-02', startDate: '2027-02-03', dutyTypeId: 'rsm', startTime: '08:00', endTime: '16:00' },
  { month: '2027-02', startDate: '2027-02-04', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-02', startDate: '2027-02-06', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-02', startDate: '2027-02-07', dutyTypeId: 'rsm', startTime: '08:00', endTime: '16:00' },
  { month: '2027-02', startDate: '2027-02-08', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-02', startDate: '2027-02-09', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-02', startDate: '2027-02-10', dutyTypeId: 'kitchen', startTime: '10:00', endTime: '15:00' },
  { month: '2027-02', startDate: '2027-02-11', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-02', startDate: '2027-02-13', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-02', startDate: '2027-02-14', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-02', startDate: '2027-02-15', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-02', startDate: '2027-02-16', dutyTypeId: 'kitchen', startTime: '10:00', endTime: '15:00' },
  { month: '2027-02', startDate: '2027-02-17', dutyTypeId: 'rsm', startTime: '08:00', endTime: '16:00' },
  { month: '2027-02', startDate: '2027-02-20', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-02', startDate: '2027-02-21', endDate: '2027-02-25', dutyTypeId: 'escort', startTime: '07:00', endTime: '19:00', mode: 'block', note: 'תדריך ביום רביעי טרם התורנות' },
  { month: '2027-02', startDate: '2027-02-23', dutyTypeId: 'bunker-night', startTime: '19:30', endTime: '08:00' },
  { month: '2027-02', startDate: '2027-02-24', dutyTypeId: 'bunker-morning', startTime: '07:30', endTime: '20:00' },
  { month: '2027-02', startDate: '2027-02-25', dutyTypeId: 'kitchen', startTime: '10:00', endTime: '15:00' },
  { month: '2027-02', startDate: '2027-02-28', dutyTypeId: 'rsm', startTime: '08:00', endTime: '16:00' },
];

/** One-time seed of January and February 2027 duty requirements. */
export const REQUIREMENTS_2027_SEED: DutyRequirement[] = SEED_ROWS.map((row, index) => {
  const endDate = row.endDate ?? row.startDate;
  return {
    id: `seed-2027-${row.month.slice(5)}-${String(index + 1).padStart(2, '0')}`,
    month: row.month,
    dutyTypeId: row.dutyTypeId,
    mode: row.mode ?? (endDate > row.startDate ? 'block' : 'daily'),
    startDate: row.startDate,
    endDate,
    startTime: row.startTime,
    endTime: row.endTime,
    quota: 1,
    ...(row.note ? { note: row.note } : {}),
  };
});

interface MahaSeedRow {
  startDate: string;
  dutyTypeId: string;
  startTime: string;
  endTime: string;
}

// January 2027 duties from the unit list whose executing unit is מע״מ.
const MAHA_SEED_ROWS: MahaSeedRow[] = [
  { startDate: '2027-01-01', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-01-04', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-01-07', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-01-09', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-01-12', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-01-14', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-01-17', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-01-19', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-01-23', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-01-24', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-01-26', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-01-28', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-01-31', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
];

/** One-time seed of the January 2027 מַחְ״א reinforcement requirements. */
export const MAHA_REQUIREMENTS_2027_SEED: DutyRequirement[] = MAHA_SEED_ROWS.map((row, index) => ({
  id: `seed-2027-maha-${String(index + 1).padStart(2, '0')}`,
  month: '2027-01',
  dutyTypeId: row.dutyTypeId,
  mode: 'daily',
  startDate: row.startDate,
  endDate: row.startDate,
  startTime: row.startTime,
  endTime: row.endTime,
  quota: 1,
}));

// February 2027 duties from the unit list whose executing unit is מע״מ.
const MAHA_FEBRUARY_SEED_ROWS: MahaSeedRow[] = [
  { startDate: '2027-02-01', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-02-02', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-02-05', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-02-07', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-02-11', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-02-12', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-02-16', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-02-21', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-02-22', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-02-24', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
  { startDate: '2027-02-26', dutyTypeId: MAHA_NIGHT_DUTY_ID, startTime: '19:30', endTime: '08:00' },
  { startDate: '2027-02-27', dutyTypeId: MAHA_MORNING_DUTY_ID, startTime: '07:30', endTime: '20:00' },
];

/** One-time seed of the February 2027 מַחְ״א reinforcement requirements. */
export const MAHA_FEB_REQUIREMENTS_2027_SEED: DutyRequirement[] =
  MAHA_FEBRUARY_SEED_ROWS.map((row, index) => ({
    id: `seed-2027-maha-feb-${String(index + 1).padStart(2, '0')}`,
    month: '2027-02',
    dutyTypeId: row.dutyTypeId,
    mode: 'daily',
    startDate: row.startDate,
    endDate: row.startDate,
    startTime: row.startTime,
    endTime: row.endTime,
    quota: 1,
  }));
