import { useState } from 'react';
import type { AppData, SoldierAccount, UserRole } from '../types';
import { adminUsername } from '../lib/auth';
import { accountForSoldier } from '../services/remoteService';
import { Badge, Button, Card, Field, inputClass } from './ui';
import LoginTab from './LoginTab';

interface Props {
  data: AppData;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
  /** True when the app talks to the shared server. */
  remote: boolean;
  remoteKeyProblem: 'secret' | null;
  /** Logins that exist on the server, mapped to roster rows. */
  accounts: SoldierAccount[];
  onSignIn: (username: string, password: string) => Promise<string | null>;
  onLogout: () => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<string | null>;
  onCreateAccount: (soldierId: string, personalNumber: string) => Promise<string | null>;
  /** Creates a login for every active soldier that has none yet. */
  onCreateAllAccounts: () => Promise<string | null>;
  onResetAccount: (userId: string, personalNumber: string) => Promise<string | null>;
  onDeleteAccount: (userId: string) => Promise<string | null>;
}

const CAPABILITIES: Record<UserRole, string[]> = {
  admin: [
    'צפייה בלוח השיבוצים ובכל כרטיסי התורנות',
    'שיבוץ אוטומטי, עריכת כרטיס, החלפת חיילים ומחיקת שיבוץ',
    'אישור ניקוד החודש, ביטולו וצפייה בטבלת הניקוד',
    'ניהול חיילים, פטורים, העדפות וחשבונות כניסה',
    'צפייה באילוצים של כל החיילים (לקריאה בלבד)',
    'דרישות תורנות והגדרות תורנות',
    'גיבוי וייבוא של הנתונים',
  ],
  soldier: [
    'צפייה בלוח השיבוצים',
    'סימון אילוצים חודשיים שלי וכתיבת סיבה',
    'שליחת בקשת פטורים ובקשת ת״ש עם מסמכים',
    'ציון העדפות לתורנויות (למעט הגנ"ש)',
    'צפייה בתורנויות שלי בחודש הנבחר',
    'ייצוא השיבוץ לאקסל והעתקה ל-WhatsApp',
  ],
  guest: [
    'צפייה בלוח השיבוצים',
    'ייצוא השיבוץ לאקסל',
    'העתקת סיכום השיבוץ ל-WhatsApp',
  ],
};

export default function UsersTab({
  data,
  onChange,
  notify,
  remote,
  remoteKeyProblem,
  accounts,
  onSignIn,
  onLogout,
  onChangePassword,
  onCreateAccount,
  onCreateAllAccounts,
  onResetAccount,
  onDeleteAccount,
}: Props) {
  const role = data.settings.currentRole;
  const isAdmin = role === 'admin';
  const me =
    role === 'soldier'
      ? data.soldiers.find((soldier) => soldier.id === data.settings.currentSoldierId) ?? null
      : null;

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<string | null>(null);

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordError('הסיסמאות אינן זהות');
      return;
    }
    const problem = await onChangePassword(currentPassword, newPassword);
    if (problem) {
      setPasswordError(problem);
      return;
    }
    setPasswordError(null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const runAccountAction = async (key: string, action: () => Promise<string | null>) => {
    setBusyAction(key);
    setAccountError(null);
    const problem = await action();
    setBusyAction(null);
    if (problem) setAccountError(problem);
    else setResetTarget(null);
  };

  /** Local mode: the password lives in this browser, so reset is a plain edit. */
  const resetLocalPassword = (soldierId: string, name: string, personalNumber: string) => {
    if (!window.confirm(`לאפס את הסיסמה של ${name}? הסיסמה תחזור להיות המספר האישי.`)) {
      return;
    }
    onChange((prev) => ({
      ...prev,
      soldiers: prev.soldiers.map((soldier) =>
        soldier.id === soldierId ? { ...soldier, password: personalNumber } : soldier,
      ),
    }));
    setResetTarget(null);
    notify(`הסיסמה של ${name} אופסה`);
  };

  const accountFor = (soldier: { id: string; personalNumber: string }) =>
    accountForSoldier(soldier, accounts);
  const orphanAccounts = accounts.filter(
    (account) =>
      !data.soldiers.some(
        (soldier) =>
          soldier.id === account.soldierId ||
          (!account.soldierId && soldier.personalNumber === account.personalNumber),
      ),
  );
  const missingAccounts = data.soldiers.filter(
    (soldier) =>
      soldier.isActive &&
      soldier.personalNumber.length > 0 &&
      !accountFor(soldier),
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
          {isAdmin ? 'משתמשים והרשאות' : role === 'soldier' ? 'החשבון שלי' : 'כניסה למערכת'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isAdmin
            ? 'הניהול נעשה בחשבון מנהל. כל חייל מתחבר עם המספר האישי שלו ומעדכן אילוצים, פטורים והעדפות.'
            : role === 'soldier'
              ? 'כאן אפשר להחליף סיסמה, לראות את ההרשאות שלך ולנתק את החשבון.'
              : 'התחברו עם המספר האישי והסיסמה שקיבלתם.'}
        </p>
      </div>

      {role === 'guest' ? (
        <LoginTab onSignIn={onSignIn} remoteKeyProblem={remoteKeyProblem} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                המשתמש הנוכחי
              </h3>
              {isAdmin ? <Badge tone="success">מנהל</Badge> : <Badge tone="indigo">חייל</Badge>}
            </div>

            {isAdmin ? (
              <>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  מחובר כמנהל המערכת. יש לך גישה מלאה לכל הלשוניות.
                </p>
                <div className="mt-3 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    שם הכניסה שלך
                  </span>
                  <span
                    dir="ltr"
                    className="block text-left font-medium text-slate-800 dark:text-slate-100"
                  >
                    {adminUsername(data.settings)}
                  </span>
                </div>
                <div className="mt-3">
                  <Button variant="danger" onClick={() => void onLogout()}>
                    יציאה ממצב מנהל
                  </Button>
                </div>
              </>
            ) : (
              <>
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">שם</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-100">
                      {me?.fullName ?? '—'}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">מספר אישי</dt>
                    <dd dir="ltr" className="text-left font-medium text-slate-800 dark:text-slate-100">
                      {me?.personalNumber ?? '—'}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3">
                  <Button variant="danger" onClick={() => void onLogout()}>
                    יציאה
                  </Button>
                </div>
              </>
            )}
          </Card>

          <Card>
            <form onSubmit={savePassword} className="space-y-3">
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                החלפת סיסמה
              </h3>
              <Field label="סיסמה נוכחית">
                <input
                  className={`${inputClass} text-left`}
                  dir="ltr"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="סיסמה חדשה">
                  <input
                    className={`${inputClass} text-left`}
                    dir="ltr"
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    autoComplete="new-password"
                  />
                </Field>
                <Field label="אימות סיסמה">
                  <input
                    className={`${inputClass} text-left`}
                    dir="ltr"
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                  />
                </Field>
              </div>
              {passwordError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-300">
                  {passwordError}
                </p>
              )}
              <Button type="submit" variant="primary">
                עדכון סיסמה
              </Button>
              {remote && (
                <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                  הסיסמה נשמרת מוצפנת. אף אחד, גם לא המנהל, לא יכול לקרוא אותה.
                </p>
              )}
            </form>
          </Card>
        </div>
      )}

      {isAdmin && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                חשבונות חיילים
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                לכל חייל חשבון אישי. הסיסמה הראשונית היא המספר האישי, ואפשר לאפס אותה למספר האישי בכל רגע.
              </p>
            </div>
            <Badge tone="info">
              {remote ? `${accounts.length} חשבונות` : `${data.soldiers.length} חשבונות`}
            </Badge>
          </div>

          {accountError && (
            <p className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200">
              {accountError}
            </p>
          )}

          {remote && missingAccounts.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                disabled={busyAction === 'create-all'}
                onClick={() => void runAccountAction('create-all', onCreateAllAccounts)}
              >
                {busyAction === 'create-all'
                  ? 'יוצר חשבונות…'
                  : `יצירת חשבונות לכל החיילים (${missingAccounts.length})`}
              </Button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                הסיסמה הראשונית היא המספר האישי.
              </span>
            </div>
          )}

          <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-right text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">שם החייל</th>
                  <th className="px-3 py-2 font-medium">מספר אישי</th>
                  <th className="px-3 py-2 font-medium">{remote ? 'חשבון' : 'סיסמה'}</th>
                  <th className="px-3 py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {data.soldiers
                  .slice()
                  .sort((a, b) => a.fullName.localeCompare(b.fullName, 'he'))
                  .map((soldier) => {
                    const account = accountFor(soldier);
                    return (
                      <tr
                        key={soldier.id}
                        className="border-t border-slate-100 dark:border-slate-800"
                      >
                        <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-200">
                          {soldier.fullName}
                          {!soldier.isActive && (
                            <span className="ms-1 text-xs text-slate-400 dark:text-slate-500">
                              (בארכיון)
                            </span>
                          )}
                        </td>
                        <td
                          dir="ltr"
                          className="px-3 py-2 text-left text-slate-600 dark:text-slate-300"
                        >
                          {soldier.personalNumber}
                        </td>
                        <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                          {remote ? (
                            account ? (
                              <Badge tone="success">יש חשבון</Badge>
                            ) : (
                              <Badge tone="hard">אין חשבון</Badge>
                            )
                          ) : soldier.password === soldier.personalNumber ? (
                            'ברירת מחדל'
                          ) : (
                            'שונתה'
                          )}
                        </td>
                        <td className="px-3 py-2 text-left">
                          {resetTarget === soldier.id ? (
                            <span className="inline-flex flex-wrap gap-1">
                              {remote && account && (
                                <Button
                                  variant="danger"
                                  disabled={busyAction === `reset-${soldier.id}`}
                                  onClick={() =>
                                    void runAccountAction(`reset-${soldier.id}`, () =>
                                      onResetAccount(account.userId, soldier.personalNumber),
                                    )
                                  }
                                >
                                  איפוס למספר האישי
                                </Button>
                              )}
                              {remote && account && (
                                <Button
                                  variant="ghost"
                                  disabled={busyAction === `delete-${soldier.id}`}
                                  onClick={() =>
                                    void runAccountAction(`delete-${soldier.id}`, () =>
                                      onDeleteAccount(account.userId),
                                    )
                                  }
                                >
                                  מחיקת חשבון
                                </Button>
                              )}
                              {!remote && (
                                <Button
                                  variant="danger"
                                  onClick={() =>
                                    resetLocalPassword(
                                      soldier.id,
                                      soldier.fullName,
                                      soldier.personalNumber,
                                    )
                                  }
                                >
                                  איפוס
                                </Button>
                              )}
                              <Button variant="ghost" onClick={() => setResetTarget(null)}>
                                ביטול
                              </Button>
                            </span>
                          ) : (
                            <Button
                              variant="ghost"
                              disabled={busyAction === `create-${soldier.id}`}
                              onClick={() => {
                                if (!remote) {
                                  setResetTarget(soldier.id);
                                  return;
                                }
                                if (!account) {
                                  void runAccountAction(`create-${soldier.id}`, () =>
                                    onCreateAccount(soldier.id, soldier.personalNumber),
                                  );
                                  return;
                                }
                                setResetTarget(soldier.id);
                              }}
                            >
                              {remote && !account ? 'יצירת חשבון' : 'ניהול חשבון'}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                {data.soldiers.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-sm text-slate-500">
                      עוד לא נוספו חיילים
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {remote && orphanAccounts.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-400/30 dark:bg-amber-500/10">
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                חשבונות שאינם משויכים לחייל ברשימה
              </p>
              <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-200">
                {orphanAccounts.map((account) => (
                  <li key={account.userId} className="flex items-center justify-between gap-2">
                    <span dir="ltr">{account.personalNumber || account.userId.slice(0, 8)}</span>
                    <Button
                      variant="ghost"
                      disabled={busyAction === `orphan-${account.userId}`}
                      onClick={() =>
                        void runAccountAction(`orphan-${account.userId}`, () =>
                          onDeleteAccount(account.userId),
                        )
                      }
                    >
                      מחיקה
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      <Card>
        <h3 className="mb-3 text-base font-bold text-slate-800 dark:text-slate-100">
          ההרשאות שלך
        </h3>
        <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
          {CAPABILITIES[role].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="text-emerald-600 dark:text-emerald-400">✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
