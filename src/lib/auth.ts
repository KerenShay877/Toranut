import type { AppData, Settings, Soldier } from '../types';

export interface AdminSession {
  role: 'admin';
}

export interface SoldierSession {
  role: 'soldier';
  soldierId: string;
}

export type Session = AdminSession | SoldierSession;

export function adminUsername(settings: Settings): string {
  return `s${settings.adminPersonalNumber}`;
}

/** True once an admin password exists in this browser (local mode only). */
export function hasAdminAccount(settings: Settings): boolean {
  return settings.adminPersonalNumber.trim().length > 0 && settings.adminPassword.length > 0;
}

/** The signed-in soldier, or null for admin/guest sessions. */
export function currentSoldier(data: AppData): Soldier | null {
  const { currentRole, currentSoldierId } = data.settings;
  if (currentRole !== 'soldier' || !currentSoldierId) return null;
  return data.soldiers.find((soldier) => soldier.id === currentSoldierId) ?? null;
}

/**
 * Local login: the admin uses `s` + personal number, soldiers use their own
 * personal number. There is no server, so this only separates roles on this
 * device.
 */
export function authenticate(data: AppData, username: string, password: string): Session | null {
  const cleanUser = username.trim().replace(/\s+/g, '').toLowerCase();
  if (!cleanUser || !password) return null;

  // Without a configured password there is no admin account to log into.
  if (hasAdminAccount(data.settings) && cleanUser === adminUsername(data.settings).toLowerCase()) {
    return password === data.settings.adminPassword ? { role: 'admin' } : null;
  }

  const digits = cleanUser.replace(/\D/g, '');
  const soldier = data.soldiers.find(
    (item) => item.personalNumber === digits && item.password === password,
  );
  return soldier ? { role: 'soldier', soldierId: soldier.id } : null;
}

export function suggestionsForPersonalNumber(data: AppData): string {
  const used = new Set(data.soldiers.map((soldier) => soldier.personalNumber));
  let candidate = 6000001;
  while (used.has(String(candidate))) candidate += 1;
  return String(candidate);
}
