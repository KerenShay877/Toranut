import { useState } from 'react';
import { Button, Card, Field, inputClass } from './ui';

interface Props {
  onSignIn: (username: string, password: string) => Promise<string | null>;
  /** Set when a secret key was put in the browser configuration by mistake. */
  remoteKeyProblem: 'secret' | null;
}

/**
 * Login only. Accounts are created on the server: the admin account in Supabase,
 * a soldier's account by the admin from the "כניסה" tab. The app never creates
 * an account and never stores a password.
 */
export default function LoginTab({ onSignIn, remoteKeyProblem }: Props) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const problem = await onSignIn(username, password);
    setBusy(false);
    if (problem) {
      setError(problem);
      return;
    }
    setUsername('');
    setPassword('');
  };

  if (remoteKeyProblem === 'secret') {
    return (
      <div className="mx-auto max-w-md">
        <Card className="border-rose-300 bg-rose-50 dark:border-rose-400/40 dark:bg-rose-500/10">
          <h2 className="text-lg font-bold text-rose-800 dark:text-rose-200">
            מפתח לא מתאים בדפדפן
          </h2>
          <p className="mt-2 text-sm leading-6 text-rose-800 dark:text-rose-200">
            בקובץ <code dir="ltr">.env</code> הוגדר מפתח סודי (<code dir="ltr">sb_secret_…</code>).
            מפתח כזה עוקף את כל הרשאות המסד ואסור שיגיע לדפדפן, ולכן האתר לא מתחבר לשרת.
          </p>
          <p className="mt-2 text-sm leading-6 text-rose-800 dark:text-rose-200">
            ב־Supabase, תחת <b>Project Settings → API Keys</b>, העתק את המפתח הציבורי
            (<code dir="ltr">sb_publishable_…</code>) אל <code dir="ltr">VITE_SUPABASE_ANON_KEY</code>,
            ואז הפעל מחדש את שרת הפיתוח.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <Card className="overflow-hidden p-0">
        <div className="bg-gradient-to-l from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-7 text-center text-white">
          <span className="text-3xl" aria-hidden="true">
            🪖
          </span>
          <h2 className="mt-2 text-xl font-extrabold">כניסה למערכת</h2>
          <p className="mt-1 text-sm text-white/80">הזינו מספר אישי וסיסמה</p>
        </div>

        <form onSubmit={submit} className="space-y-4 px-6 py-6">
          <Field label="מספר אישי">
            <input
              className={`${inputClass} text-left`}
              dir="ltr"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              autoFocus
            />
          </Field>

          <Field label="סיסמה">
            <input
              className={`${inputClass} text-left`}
              dir="ltr"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </Field>

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200">
              {error}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            className="w-full justify-center py-2"
            disabled={busy}
          >
            {busy ? 'מתחבר…' : 'כניסה'}
          </Button>

          <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
            חשבונות נוצרים בידי המנהל. אם עוד אין לך סיסמה, פנה אליו.
          </p>
        </form>
      </Card>
    </div>
  );
}
