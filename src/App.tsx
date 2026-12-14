import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { AppData, SoldierAccount, UserRole } from './types';
import { formatHebrewMonth, todayKey, toMonthKey } from './lib/dates';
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
import MyAreaTab from './components/MyAreaTab';
import UsersTab from './components/UsersTab';
import MonthPicker from './components/MonthPicker';
import { Button } from './components/ui';

interface TabDef {
  id: string;
  labelHe: string;
  icon: string;
  /** Who may open the tab. */
  roles: Array<'admin' | 'soldier' | 'guest'>;
  group: 'main' | 'manage' | 'account';
}

const TABS: TabDef[] = [
  { id: 'schedule', labelHe: 'לוח שיבוצים', icon: '📅', roles: ['admin', 'soldier', 'guest'], group: 'main' },
  { id: 'myarea', labelHe: 'האזור שלי', icon: '🪖', roles: ['soldier'], group: 'main' },
  { id: 'points', labelHe: 'טבלת ניקוד', icon: '🏆', roles: ['admin'], group: 'main' },
  { id: 'scheduleSettings', labelHe: 'דרישות החודש', icon: '🧾', roles: ['admin'], group: 'manage' },
  { id: 'constraints', labelHe: 'אילוצים', icon: '🚫', roles: ['admin'], group: 'manage' },
  { id: 'soldiers', labelHe: 'חיילים', icon: '👥', roles: ['admin'], group: 'manage' },
  { id: 'newSoldiers', labelHe: 'חיילים חדשים', icon: '🌱', roles: ['admin'], group: 'manage' },
  { id: 'duties', labelHe: 'תורנויות', icon: '⚙️', roles: ['admin'], group: 'manage' },
  { id: 'users', labelHe: 'כניסה', icon: '🔐', roles: ['admin', 'soldier', 'guest'], group: 'account' },
];

type TabId = string;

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
  const [month, setMonth] = useState<string>(() => toMonthKey(new Date()));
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
          setData(createDefaultData());
          setTab('users');
          return;
        }

        const server = await loadRemoteData();
        if (cancelled) return;
        sessionRef.current = session;
        const adopted = await adoptLocalDataIfServerEmpty(server, session);
        if (cancelled) return;
        applyServerData(applySession(adopted, session));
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
    const session = sessionRef.current;
    if (!isRemoteEnabled || !session) return;
    setRemoteBusy(true);
    try {
      const server = await loadRemoteData();
      applyServerData(applySession(server, session));
      if (session.role === 'admin') await refreshAccounts();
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
      const server = await loadRemoteData();
      sessionRef.current = session;
      const adopted = await adoptLocalDataIfServerEmpty(server, session);
      applyServerData(applySession(adopted, session));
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
      setData(createDefaultData());
      setAccounts([]);
      setTab('users');
      setToast('התנתקת');
      return;
    }
    update((prev) => ({
      ...prev,
      settings: { ...prev.settings, currentRole: 'guest', currentSoldierId: null },
    }));
    setTab('users');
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
  const activeTab: TabId = visibleTabs.some((item) => item.id === tab) ? tab : 'schedule';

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
    if (id === 'constraints') return formatHebrewMonth(month);
    return null;
  };

  const renderTab = (item: TabDef) => {
    const active = item.id === activeTab;
    const badge = badgeFor(item.id);
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setTab(item.id)}
        className={`group flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${
          active
            ? 'bg-gradient-to-l from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        <span className="text-base leading-none" aria-hidden="true">
          {item.icon}
        </span>
        <span>{item.labelHe}</span>
        {badge && (
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-4 ${
              active
                ? 'bg-white/25 text-white'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {badge}
          </span>
        )}
      </button>
    );
  };

  const mainTabs = visibleTabs.filter((item) => item.group === 'main');
  const manageTabs = visibleTabs.filter((item) => item.group === 'manage');
  const accountTabs = visibleTabs.filter((item) => item.group === 'account');

  return (
    <div dir="rtl" className="min-h-screen text-slate-800 dark:text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/80">
        <div className="h-1 w-full bg-gradient-to-l from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-xl shadow-lg shadow-indigo-500/25 sm:h-11 sm:w-11 sm:text-2xl">
              🪖
            </span>
            <div>
              <h1 className="bg-gradient-to-l from-indigo-700 to-fuchsia-700 bg-clip-text text-lg font-extrabold leading-tight text-transparent sm:text-xl dark:from-indigo-200 dark:to-fuchsia-200">
                תורנות
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
                ניהול ושיבוץ תורנויות
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <MonthPicker month={month} onChange={setMonth} />

            {isRemoteEnabled && role !== 'guest' && (
              <Button
                onClick={() => void refreshFromServer()}
                disabled={remoteBusy || !remoteReady}
                title="רענון הנתונים"
                aria-label="רענון נתונים"
                className="rounded-xl"
              >
                <span className={remoteBusy ? 'inline-block animate-spin' : ''} aria-hidden="true">
                  🔄
                </span>
              </Button>
            )}

            <Button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={theme === 'dark' ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}
              aria-label={theme === 'dark' ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}
              className="rounded-xl"
            >
              <span className="text-base leading-none" aria-hidden="true">
                {theme === 'dark' ? '☀' : '☾'}
              </span>
            </Button>

            {isAdmin && (
              <>
                <Button
                  onClick={() => downloadJsonBackup(data)}
                  title="הורדת גיבוי מלא של הנתונים"
                >
                  <span aria-hidden="true">⬇</span>
                  <span className="hidden sm:inline">גיבוי</span>
                </Button>
                <Button onClick={() => fileInputRef.current?.click()} title="ייבוא קובץ גיבוי">
                  <span aria-hidden="true">⬆</span>
                  <span className="hidden sm:inline">ייבוא</span>
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleImport}
                />
              </>
            )}
          </div>
        </div>

        <nav className="mx-auto max-w-7xl px-2 pb-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {mainTabs.map(renderTab)}
            {manageTabs.length > 0 && (
              <span
                className="mx-1 h-6 w-px shrink-0 bg-slate-200 dark:bg-slate-700"
                aria-hidden="true"
              />
            )}
            {manageTabs.map(renderTab)}
            <span className="hidden grow sm:block" />
            {accountTabs.map(renderTab)}
          </div>
        </nav>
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
            canOpenCard={role !== 'guest'}
            onOpenSettings={() => setTab('scheduleSettings')}
          />
        )}
        {activeTab === 'myarea' && role === 'soldier' && (
          <MyAreaTab data={data} month={month} onChange={update} notify={notify} onLogout={logout} />
        )}
        {activeTab === 'points' && isAdmin && <PointsTab data={data} month={month} />}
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
        {activeTab === 'users' && (
          <UsersTab
            data={data}
            onChange={update}
            notify={notify}
            remote={isRemoteEnabled}
            remoteKeyProblem={remoteKeyProblem}
            accounts={accounts}
            onSignIn={signIn}
            onLogout={logout}
            onChangePassword={changePassword}
            onCreateAccount={createAccount}
            onCreateAllAccounts={createAllAccounts}
            onResetAccount={resetAccount}
            onDeleteAccount={removeAccount}
          />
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
