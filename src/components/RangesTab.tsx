import type { UserRole } from '../types';
import { Card } from './ui';

interface Props {
  role: UserRole;
}

/**
 * Ranges and training (מטווחים ואימונים). A separate screen so a soldier finds
 * it next to the schedule instead of inside his personal area. The data model
 * is not defined yet, so for now it is a fixed empty card for both the soldier
 * and the admin who will fill it later.
 */
export default function RangesTab({ role }: Props) {
  const isAdmin = role === 'admin';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
          מטווחים ואימונים
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isAdmin
            ? 'כאן ירוכזו המטווחים והאימונים של החיילים לפני תורנויות נשק.'
            : 'המטווחים והאימונים שלך לפני תורנויות נשק.'}
        </p>
      </div>

      <Card>
        <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-slate-700">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            אין מטווחים או אימונים להצגה
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            {isAdmin
              ? 'כשהמידע יוזן, הוא יופיע כאן.'
              : 'המידע יוזן על ידי המנהל ויופיע כאן.'}
          </p>
        </div>
      </Card>
    </div>
  );
}
