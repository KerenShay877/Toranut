import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { AppData, SoldierAccount, UserRole } from './types';
import { todayKey } from './lib/dates';
import { isInGrace } from './lib/slots';
import { authenticate } from './lib/auth';
import { isRemoteEnabled, remoteKeyProblem } from './lib/supabase';
import {
  createDefaultData,
} from './constants';
import {
  downloadJsonBackup,
  importJsonFile,
  loadData,
  loadLocalCacheForMigration,
  saveData,
} from './services/storageService';
import {
  accountForSoldier,
  changeRemotePassword,
  createRemoteAccount,
  currentRemoteSession,
  deleteRemoteAccount,
  listAccounts,
  loadGuestData,
  loadRemoteData,
  resetRemoteAccount,
  saveRemoteDocument,
  saveRemoteSubmission,
  signInRemote,
  signOutRemote,
} from './services/remoteService';
import type { RemoteSession } from './services/remoteService';
import SoldiersTab from './components/SoldiersTab';
import NewSoldiersTab from './components/NewSoldiersTab';
import ConstraintsTab from './components/ConstraintsTab';
import DutiesTab from './components/DutiesTab';
import ScheduleTab from './components/ScheduleTab';
import ScheduleSettingsTab from './components/ScheduleSettingsTab';
import PointsTab from './components/PointsTab';
import PointsApprovalTab from './components/PointsApprovalTab';
import MyAreaTab from './components/MyAreaTab';
import RangesTab from './components/RangesTab';
import UsersTab from './components/UsersTab';
import LoginTab from './components/LoginTab';
import MonthPicker, { defaultCalendarMonth } from './components/MonthPicker';
import NavTabs from './components/NavTabs';
import type { NavTab } from './components/NavTabs';
import { IconButton, Menu } from './components/ui';
import type { MenuItem } from './components/ui';
import { buildWhatsappText } from './services/exportService';

const svgProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

function RefreshIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg {...svgProps} className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`}>
      <path d="M21 12a9 9 0 1 1-3.2-6.9" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg {...svgProps} className="h-4 w-4">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg {...svgProps} className="h-4 w-4">
      <path d="M20 14.4A8.5 8.5 0 0 1 9.6 4a8.5 8.5 0 1 0 10.4 10.4z" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg {...svgProps} className="h-4 w-4">
      <circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}


const TABS: NavTab[] = [
  { id: 'schedule', labelHe: 'לוח שיבוצים', roles: ['admin', 'soldier', 'guest'], group: 'main' },
  { id: 'myarea', labelHe: 'האזור שלי', roles: ['soldier'], group: 'main' },
  {
    id: 'ranges',
    labelHe: 'מטווחים ואימונים',
    roles: ['admin', 'soldier'],
    group: 'main',
  },
  { id: 'points', labelHe: 'לוח הצדק', roles: ['admin'], group: 'main' },
  { id: 'pointApproval', labelHe: 'אישור ניקוד', roles: ['admin'], group: 'manage' },
  { id: 'scheduleSettings', labelHe: 'דרישות החודש', roles: ['admin'], group: 'manage' },
  { id: 'constraints', labelHe: 'אילוצים', roles: ['admin'], group: 'manage' },
  { id: 'soldiers', labelHe: 'חיילים', roles: ['admin'], group: 'manage' },
  { id: 'newSoldiers', labelHe: 'חיילים חדשים', roles: ['admin'], group: 'manage' },
  { id: 'duties', labelHe: 'תורנויות', roles: ['admin'], group: 'manage' },
  { id: 'users', labelHe: 'משתמשים', roles: ['admin'], group: 'manage' },
  { id: 'account', labelHe: 'החשבון שלי', roles: ['soldier'], group: 'account' },
];

type TabId = string;

/**
 * The sign-in screen. It is not a tab in the row: the single session button at
 * the end of the navigation opens it when nobody is signed in.
 */
const LOGIN_TAB = 'login';

type Theme = 'dark' | 'light';

const THEME_KEY = 'toranut.theme';

/**
 * A login session on Supabase says which role the user has. If the account is
 * not linked to a roster row yet, the personal number is enough to find it.
 */
function applySession(data: AppData, session: RemoteSession): AppData {
  const soldierId =
    session.role === 'soldier'
      ? (session.soldierId ??
        data.soldiers.find((soldier) => soldier.personalNumber === session.personalNumber)?.id ??
        null)
      : null;
  return {
    ...data,
    settings: {
      ...data.settings,
      currentRole: session.role,
      currentSoldierId: soldierId,
      adminPersonalNumber:
        session.role === 'admin' ? session.personalNumber : data.settings.adminPersonalNumber,
      adminPassword: '',
    },
  };
}

export default function App() {
  // With a server, the local cache is only a cache: the screen starts empty and
  // is filled by hydration, so a stale copy is never shown or saved over.
  const [data, setData] = useState<AppData>(() =>
    isRemoteEnabled ? createDefaultData() : loadData(),
  );
  const [tab, setTab] = useState<TabId>('schedule');
  const [month, setMonth] = useState<string>(() => defaultCalendarMonth());
  const [toast, setToast] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<SoldierAccount[]>([]);
  const [remoteReady, setRemoteReady] = useState(!isRemoteEnabled);
  const [remoteBusy, setRemoteBusy] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sessionRef = useRef<RemoteSession | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  /** True for the one render that came from the server, so it is not echoed back. */
  const skipOnceRef = useRef(false);

  /** Put server data on screen without immediately writing it back. */
  const applyServerData = (next: AppData) => {
    skipOnceRef.current = true;
    setData(next);
  };

  /**
   * A roster that was typed before the server existed lives only in this
   * browser. When an admin signs in to an empty server, carry it over instead of
   * showing an empty app.
   */
  const adoptLocalDataIfServerEmpty = async (
    server: AppData,
    session: RemoteSession,
  ): Promise<AppData> => {
    if (session.role !== 'admin') return server;
    const serverEmpty =
      server.soldiers.length === 0 &&
      server.requirements.length === 0 &&
      Object.keys(server.schedules).length === 0;
    if (!serverEmpty) return server;
    const local = loadLocalCacheForMigration();
    if (!local) return server;

    // Constraints belong to the soldiers' own rows on the server, so they are
    // not part of the shared document. Everything else is uploaded once.
    const adopted: AppData = { ...local, constraints: [] };
    await saveRemoteDocument(adopted);
    setToast('הרשימה נטענה');
    return adopted;
  };

  useEffect(() => {
    if (!remoteReady) return;
    // In server mode an empty document must never replace the local cache: it
    // could be the last local copy of data that has not reached the server yet.
    const empty = data.soldiers.length === 0 && data.requirements.length === 0;
    if (isRemoteEnabled && empty) return;
    saveData(data);
  }, [data, remoteReady]);

  /* ----------------------------------------------------------------------- */
  /* Server sync                                                             */
  /* ----------------------------------------------------------------------- */

  const refreshAccounts = async () => {
    try {
      setAccounts(await listAccounts());
    } catch {
      /* Only the admin may list accounts; a failure just hides the status. */
    }
  };

  const persist = async (snapshot: AppData) => {
    const session = sessionRef.current;
    if (!session) return;
    setRemoteBusy(true);
    try {
      if (session.role === 'admin') {
        await saveRemoteDocument(snapshot);
      } else {
        const soldierId = snapshot.settings.currentSoldierId;
        const me = snapshot.soldiers.find((soldier) => soldier.id === soldierId);
        if (!soldierId || !me) return;
        await saveRemoteSubmission(
          soldierId,
          snapshot.constraints.filter((constraint) => constraint.soldierId === soldierId),
          me.exemptionRequest,
          me.serviceRequest,
        );
      }
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'השמירה לשרת נכשלה');
    } finally {
      setRemoteBusy(false);
    }
  };

  // First load: restore the session, then replace the local cache with the
  // shared document. Nothing is written to the server before this finishes.
  useEffect(() => {
    if (!isRemoteEnabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const session = await currentRemoteSession();
        if (cancelled) return;

        if (!session) {
          sessionRef.current = null;
          try {
            const guest = await loadGuestData();
            if (cancelled) return;
            applyServerData(guest);
          } catch {
            if (cancelled) return;
            setData(createDefaultData());
          }
          setTab('schedule');
          return;
        }

        const loaded = await loadRemoteData(session);
        if (cancelled) return;
        const server = loaded.data;
        sessionRef.current = session;
        const adopted = await adoptLocalDataIfServerEmpty(server, session);
        if (cancelled) return;
        const resolved = applySession(adopted, session);
        if (session.role === 'admin' && loaded.migrated) {
          try {
            await saveRemoteDocument(resolved);
          } catch {
            /* The next admin edit will retry the save. */
          }
        }
        applyServerData(resolved);
        if (session.role === 'admin') void refreshAccounts();
      } catch (error) {
        if (cancelled) return;
        setData(createDefaultData());
        setToast(error instanceof Error ? error.message : 'טעינת הנתונים נכשלה');
      } finally {
        if (!cancelled) setRemoteReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced write: admins write the shared document, soldiers only their own
  // row (constraints + requests). Guests never write anything.
  useEffect(() => {
    if (!isRemoteEnabled || !remoteReady) return;
    const session = sessionRef.current;
    if (!session) return;
    if (skipOnceRef.current) {
      skipOnceRef.current = false;
      return;
    }
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    const snapshot = data;
    saveTimerRef.current = window.setTimeout(() => {
      void persist(snapshot);
    }, 700);
  }, [data, remoteReady]);

  const refreshFromServer = async () => {
    if (!isRemoteEnabled) return;
    const session = sessionRef.current;
    setRemoteBusy(true);
    try {
      if (session) {
        const loaded = await loadRemoteData(session);
        const resolved = applySession(loaded.data, session);
        if (session.role === 'admin' && loaded.migrated) {
          try {
            await saveRemoteDocument(resolved);
          } catch {
            /* The next admin edit will retry the save. */
          }
        }
        applyServerData(resolved);
        if (session.role === 'admin') await refreshAccounts();
      } else {
        applyServerData(await loadGuestData());
      }
      setToast('הנתונים עודכנו');
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'רענון הנתונים נכשל');
    } finally {
      setRemoteBusy(false);
    }
  };

  /* ----------------------------------------------------------------------- */
  /* Accounts                                                                */
  /* ----------------------------------------------------------------------- */

  const signIn = async (username: string, password: string): Promise<string | null> => {
    if (!isRemoteEnabled) {
      const session = authenticate(data, username, password);
      if (!session) return 'מספר אישי או סיסמה שגויים';
      update((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          currentRole: session.role,
          currentSoldierId: session.role === 'soldier' ? session.soldierId : null,
        },
      }));
      setTab(session.role === 'soldier' ? 'myarea' : 'schedule');
      setToast(session.role === 'admin' ? 'התחברת כמנהל' : 'התחברת');
      return null;
    }

    setRemoteBusy(true);
    try {
      const session = await signInRemote(username, password);
      const loaded = await loadRemoteData(session);
      sessionRef.current = session;
      const adopted = await adoptLocalDataIfServerEmpty(loaded.data, session);
      const resolved = applySession(adopted, session);
      if (session.role === 'admin' && loaded.migrated) {
        try {
          await saveRemoteDocument(resolved);
        } catch {
          /* The next admin edit will retry the save. */
        }
      }
      applyServerData(resolved);
      if (session.role === 'admin') await refreshAccounts();
      setTab(session.role === 'soldier' ? 'myarea' : 'schedule');
      setToast(session.role === 'admin' ? 'התחברת כמנהל' : `התחברת, ${username.replace(/\D/g, '')}`);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'ההתחברות נכשלה';
    } finally {
      setRemoteBusy(false);
    }
  };

  const logout = async () => {
    if (isRemoteEnabled) {
      await signOutRemote();
      sessionRef.current = null;
      setAccounts([]);
      try {
        applyServerData(await loadGuestData());
      } catch {
        setData(createDefaultData());
      }
      setTab('schedule');
      setToast('התנתקת');
      return;
    }
    update((prev) => ({
      ...prev,
      settings: { ...prev.settings, currentRole: 'guest', currentSoldierId: null },
    }));
    setTab('schedule');
    setToast('התנתקת');
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<string | null> => {
    if (newPassword.length < 6) return 'הסיסמה החדשה חייבת להכיל לפחות 6 תווים';

    if (isRemoteEnabled) {
      const session = sessionRef.current;
      if (!session) return 'יש להתחבר מחדש';
      const username =
        session.role === 'admin' ? `s${session.personalNumber}` : session.personalNumber;
      try {
        await changeRemotePassword(username, currentPassword, newPassword);
        setToast('הסיסמה עודכנה');
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : 'עדכון הסיסמה נכשל';
      }
    }

    const role = data.settings.currentRole;
    const existing =
      role === 'admin'
        ? data.settings.adminPassword
        : (data.soldiers.find((soldier) => soldier.id === data.settings.currentSoldierId)
            ?.password ?? '');
    if (currentPassword !== existing) return 'הסיסמה הנוכחית שגויה';
    if (role === 'admin') {
      update((prev) => ({
        ...prev,
        settings: { ...prev.settings, adminPassword: newPassword },
      }));
    } else {
      update((prev) => ({
        ...prev,
        soldiers: prev.soldiers.map((soldier) =>
          soldier.id === prev.settings.currentSoldierId
            ? { ...soldier, password: newPassword }
            : soldier,
        ),
      }));
    }
    setToast('הסיסמה עודכנה');
    return null;
  };

  const createAccount = async (soldierId: string, personalNumber: string) => {
    try {
      await createRemoteAccount(soldierId, personalNumber, personalNumber);
      await refreshAccounts();
      setToast('החשבון נוצר. הסיסמה הראשונית היא המספר האישי.');
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'יצירת החשבון נכשלה';
    }
  };

  const resetAccount = async (userId: string, personalNumber: string) => {
    if (personalNumber.length < 6) {
      return 'איפוס לסיסמת ברירת מחדל דורש מספר אישי של 6 ספרות לפחות';
    }
    try {
      await resetRemoteAccount(userId, personalNumber);
      await refreshAccounts();
      setToast('הסיסמה אופסה למספר האישי');
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'איפוס הסיסמה נכשל';
    }
  };

  /** One click for a whole roster: every active soldier without a login. */
  const createAllAccounts = async (): Promise<string | null> => {
    const missing = data.soldiers.filter(
      (soldier) =>
        soldier.isActive &&
        soldier.personalNumber.length > 0 &&
        !accountForSoldier(soldier, accounts),
    );
    if (missing.length === 0) return null;

    let created = 0;
    for (const soldier of missing) {
      try {
        await createRemoteAccount(soldier.id, soldier.personalNumber, soldier.personalNumber);
        created += 1;
      } catch (error) {
        await refreshAccounts();
        const reason = error instanceof Error ? error.message : 'שגיאה לא צפויה';
        setToast(`נוצרו ${created} חשבונות ואז נעצר: ${reason}`);
        return reason;
      }
    }
    await refreshAccounts();
    setToast(`נוצרו ${created} חשבונות. הסיסמה הראשונית היא המספר האישי.`);
    return null;
  };

  const removeAccount = async (userId: string) => {
    try {
      await deleteRemoteAccount(userId);
      await refreshAccounts();
      setToast('החשבון נמחק');
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'מחיקת החשבון נכשלה';
    }
  };

  /* ----------------------------------------------------------------------- */
  /* Data actions                                                            */
  /* ----------------------------------------------------------------------- */

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* No persistence available: the theme still works for this session. */
    }
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (message: string) => setToast(message);
  const update = (updater: (prev: AppData) => AppData) => setData(updater);

  const role: UserRole = data.settings.currentRole;
  const isAdmin = role === 'admin';

  const visibleTabs = TABS.filter((item) => item.roles.includes(role));
  const activeTab: TabId =
    tab === LOGIN_TAB && role === 'guest'
      ? LOGIN_TAB
      : visibleTabs.some((item) => item.id === tab)
        ? tab
        : 'schedule';

  const today = todayKey();
  const graceCount = data.soldiers.filter(
    (soldier) => soldier.isActive && isInGrace(soldier, today),
  ).length;
  const activeSoldierCount = data.soldiers.filter(
    (soldier) => soldier.isActive && !isInGrace(soldier, today),
  ).length;

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const imported = await importJsonFile(file);
      const question = isRemoteEnabled
        ? 'ייבוא גיבוי יחליף את החיילים, התורנויות, הדרישות והשיבוצים בשרת. אילוצים אישיים של חיילים נשמרים אצל החיילים ולכן אינם נכללים. להמשיך?'
        : 'ייבוא גיבוי יחליף את כל הנתונים הקיימים בדפדפן. להמשיך?';
      if (!window.confirm(question)) return;
      // Constraint reasons belong to the soldiers' own rows, never to the
      // shared document, so an import must not resurrect them.
      setData(isRemoteEnabled ? { ...imported, constraints: [] } : imported);
      notify('הגיבוי יובא בהצלחה');
    } catch {
      notify('שגיאה בקריאת קובץ הגיבוי');
    }
  };

  const badgeFor = (id: string) => {
    if (id === 'soldiers') return String(activeSoldierCount);
    if (id === 'newSoldiers') return String(graceCount);
    return null;
  };

  const copySummary = async () => {
    const text = buildWhatsappText(data, month);
    if (!text) {
      notify('אין שיבוץ להעתקה בחודש זה');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      notify('סיכום השיבוץ הועתק ללוח');
    } catch {
      notify('לא ניתן להעתיק אוטומטית — נסה שוב');
    }
  };

  const topActions: MenuItem[] = [
    {
      label: theme === 'dark' ? 'מצב בהיר' : 'מצב כהה',
      hint: 'תצוגת המסך',
      onSelect: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
      mobileOnly: true,
    },
    { label: 'העתקת סיכום', hint: 'להודעה ב־WhatsApp', onSelect: () => void copySummary() },
  ];
  if (isAdmin) {
    topActions.push(
      {
        label: 'הורדת גיבוי',
        hint: 'כל הנתונים כקובץ JSON',
        onSelect: () => downloadJsonBackup(data),
      },
      {
        label: 'ייבוא גיבוי',
        hint: 'החלפת הנתונים בקובץ',
        onSelect: () => fileInputRef.current?.click(),
      },
    );
  }

  return (
    <div dir="rtl" className="min-h-screen text-slate-800 dark:text-slate-100">
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-xl dark:bg-slate-950/85">
        <div className="h-1 w-full bg-gradient-to-l from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5">
          <div className="flex min-w-0 shrink items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-xl shadow-lg shadow-indigo-500/25 sm:h-10 sm:w-10">
              🪖
            </span>
            <div className="hidden min-w-0 sm:block">
              <h1 className="bg-gradient-to-l from-indigo-700 to-fuchsia-700 bg-clip-text text-lg font-extrabold leading-tight text-transparent dark:from-indigo-200 dark:to-fuchsia-200">
                תורנות
              </h1>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                ניהול ושיבוץ תורנויות
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <MonthPicker month={month} onChange={setMonth} />

            <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              {isRemoteEnabled && (
                <IconButton
                  label="רענון נתונים"
                  onClick={() => void refreshFromServer()}
                  disabled={remoteBusy || !remoteReady}
                >
                  <RefreshIcon spinning={remoteBusy} />
                </IconButton>
              )}

              <IconButton
                label={theme === 'dark' ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="hidden sm:flex"
              >
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              </IconButton>

              <Menu label={<DotsIcon />} ariaLabel="עוד" items={topActions} />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImport}
            />
          </div>
        </div>

        <NavTabs
          tabs={visibleTabs}
          active={activeTab}
          onSelect={setTab}
          badgeFor={badgeFor}
          session={{
            labelHe: role === 'guest' ? 'כניסה' : 'יציאה',
            tone: role === 'guest' ? 'enter' : 'leave',
            onSelect: () => {
              if (role === 'guest') setTab(LOGIN_TAB);
              else void logout();
            },
          }}
        />
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-4 sm:py-6">
        {!remoteReady && (
          <p className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-800 dark:border-indigo-400/40 dark:bg-indigo-500/10 dark:text-indigo-200">
            טוען נתונים…
          </p>
        )}

        {activeTab === 'schedule' && (
          <ScheduleTab
            data={data}
            month={month}
            onChange={update}
            notify={notify}
            canEdit={isAdmin}
            onOpenSettings={() => setTab('scheduleSettings')}
          />
        )}
        {activeTab === 'myarea' && role === 'soldier' && (
          <MyAreaTab data={data} month={month} onChange={update} notify={notify} />
        )}
        {activeTab === 'ranges' && role !== 'guest' && (
          <RangesTab
            data={data}
            month={month}
            canEdit={isAdmin}
            onChange={update}
            notify={notify}
          />
        )}
        {activeTab === 'points' && <PointsTab data={data} />}
        {activeTab === 'pointApproval' && isAdmin && (
          <PointsApprovalTab data={data} month={month} onChange={update} notify={notify} />
        )}
        {activeTab === 'scheduleSettings' && isAdmin && (
          <ScheduleSettingsTab
            data={data}
            month={month}
            onChange={update}
            notify={notify}
            onBackToBoard={() => setTab('schedule')}
          />
        )}
        {activeTab === 'soldiers' && isAdmin && (
          <SoldiersTab
            data={data}
            onChange={update}
            notify={notify}
            onGoToNewSoldiers={() => setTab('newSoldiers')}
          />
        )}
        {activeTab === 'newSoldiers' && isAdmin && (
          <NewSoldiersTab data={data} onChange={update} notify={notify} />
        )}
        {activeTab === 'constraints' && isAdmin && (
          <ConstraintsTab data={data} month={month} />
        )}
        {activeTab === 'duties' && isAdmin && (
          <DutiesTab data={data} onChange={update} notify={notify} />
        )}
        {activeTab === 'users' && isAdmin && (
          <UsersTab
            data={data}
            onChange={update}
            notify={notify}
            remote={isRemoteEnabled}
            accounts={accounts}
            onChangePassword={changePassword}
            onCreateAccount={createAccount}
            onCreateAllAccounts={createAllAccounts}
            onResetAccount={resetAccount}
            onDeleteAccount={removeAccount}
          />
        )}
        {activeTab === 'account' && role === 'soldier' && (
          <UsersTab
            data={data}
            onChange={update}
            notify={notify}
            remote={isRemoteEnabled}
            accounts={accounts}
            onChangePassword={changePassword}
            onCreateAccount={createAccount}
            onCreateAllAccounts={createAllAccounts}
            onResetAccount={resetAccount}
            onDeleteAccount={removeAccount}
          />
        )}
        {activeTab === LOGIN_TAB && role === 'guest' && (
          <LoginTab onSignIn={signIn} remoteKeyProblem={remoteKeyProblem} />
        )}
      </main>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
          <div className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
