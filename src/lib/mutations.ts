import type { AppData, DutyRequirement, Soldier } from '../types';

export function upsertSoldier(data: AppData, soldier: Soldier): AppData {
  const exists = data.soldiers.some((item) => item.id === soldier.id);
  return {
    ...data,
    soldiers: exists
      ? data.soldiers.map((item) => (item.id === soldier.id ? soldier : item))
      : [...data.soldiers, soldier],
  };
}

export function removeSoldier(data: AppData, soldierId: string): AppData {
  const schedules = Object.fromEntries(
    Object.entries(data.schedules).map(([month, schedule]) => [
      month,
      {
        ...schedule,
        assignments: schedule.assignments.map((assignment) =>
          assignment.soldierId === soldierId
            ? { ...assignment, soldierId: null, note: 'החייל הוסר מהמערכת' }
            : assignment,
        ),
      },
    ]),
  ) as AppData['schedules'];

  return {
    ...data,
    soldiers: data.soldiers.filter((soldier) => soldier.id !== soldierId),
    constraints: data.constraints.filter((constraint) => constraint.soldierId !== soldierId),
    schedules,
  };
}

export function setSoldierGrace(
  data: AppData,
  soldierId: string,
  graceUntil: string | null,
): AppData {
  return {
    ...data,
    soldiers: data.soldiers.map((soldier) =>
      soldier.id === soldierId ? { ...soldier, graceUntil } : soldier,
    ),
  };
}

export function updateRequirement(
  data: AppData,
  requirementId: string,
  patch: Partial<DutyRequirement>,
): AppData {
  return {
    ...data,
    requirements: data.requirements.map((requirement) =>
      requirement.id === requirementId ? { ...requirement, ...patch } : requirement,
    ),
  };
}

export function removeRequirement(data: AppData, requirementId: string): AppData {
  const schedules = Object.fromEntries(
    Object.entries(data.schedules).map(([month, schedule]) => [
      month,
      schedule.committed || schedule.placementApproved
        ? schedule
        : {
            ...schedule,
            assignments: schedule.assignments.filter(
              (assignment) => assignment.requirementId !== requirementId,
            ),
          },
    ]),
  ) as AppData['schedules'];

  return {
    ...data,
    requirements: data.requirements.filter(
      (requirement) => requirement.id !== requirementId,
    ),
    schedules,
  };
}
