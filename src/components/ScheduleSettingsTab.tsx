import type { AppData } from '../types';
import { formatHebrewMonth } from '../lib/dates';
import { guardSlotCount } from '../lib/guardScheduler';
import { Badge, Button, Card } from './ui';
import RequirementsPanel from './RequirementsPanel';

interface Props {
  data: AppData;
  month: string;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
  onBackToBoard: () => void;
}

export default function ScheduleSettingsTab({
  data,
  month,
  onChange,
  notify,
  onBackToBoard,
}: Props) {
  const guardSlots = guardSlotCount(data, month);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            הגדרות השיבוץ — {formatHebrewMonth(month)}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            מה צריך לאייש החודש: איזו תורנות, באילו תאריכים, בשעות ובכמה חיילים.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onBackToBoard}>← חזרה ללוח השיבוצים</Button>
        </div>
      </div>

      <RequirementsPanel
        data={data}
        month={month}
        onChange={onChange}
        notify={notify}
        defaultOpen
      />

      <Card className="border-rose-200 bg-rose-50/60 dark:border-rose-400/30 dark:bg-rose-500/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
            שיבוץ הגנ״ש — בנפרד מהתורנויות הרגילות
          </h3>
          <Badge tone="hard">בהמתנה לקריטריונים</Badge>
        </div>
        <p className="mt-2 text-xs leading-5 text-rose-900/90 dark:text-rose-100/90">
          הגנ״ש אינו נכלל ב„שבץ אוטומטית”. דרישות הגנ״ש מוגדרות ברשימה שלמעלה כרגיל
          (למשל בלוק אחד לכל הטווח), והשיבוץ שלהן ייווצר על ידי שיבוץ נפרד
          (<code dir="ltr">guardScheduler.ts</code>) ברגע שהקריטריונים יוגדרו.
        </p>
        <p className="mt-1 text-xs leading-5 text-rose-900/90 dark:text-rose-100/90">
          {guardSlots > 0
            ? `מוגדרות ${guardSlots} משבצות הגנ״ש לחודש ${formatHebrewMonth(month)} — הן יופיעו בלוח השיבוצים יחד עם שאר התורנויות, ייכללו בניקוד ובאישור החודש ברגע שהשיבוץ הנפרד יופעל.`
            : `לא הוגדרו משבצות הגנ״ש לחודש ${formatHebrewMonth(month)}. אפשר להוסיף דרישה עם סוג תורנות „הגנ״ש” למעלה.`}
        </p>
      </Card>

      <Card className="border-indigo-200 bg-indigo-50/60 dark:border-indigo-400/30 dark:bg-indigo-500/10">
        <h3 className="mb-1 text-sm font-bold text-indigo-900 dark:text-indigo-100">
          איך זה עובד?
        </h3>
        <ul className="list-inside list-disc space-y-1 text-xs text-indigo-900/90 dark:text-indigo-100/90">
          <li>
            <strong>כל יום</strong> — משבצת לכל תאריך בטווח, למשל תורנות תזונה או רס״ר.
          </li>
          <li>
            <strong>בלוק אחד</strong> — חייל אחד לכל הטווח, למשל ליווי קבלנים או הגנ״ש.
          </li>
          <li>אחרי שינוי ברשימה צריך לשבץ מחדש.</li>
        </ul>
      </Card>
    </div>
  );
}
