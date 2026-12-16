import type { AppData } from '../types';
import { formatHebrewMonth } from '../lib/dates';
import { Button } from './ui';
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
    </div>
  );
}
