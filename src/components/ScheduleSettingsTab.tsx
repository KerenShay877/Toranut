import type { AppData } from '../types';
import { formatHebrewMonth } from '../lib/dates';
import { Badge, Button } from './ui';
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
  const schedule = data.schedules[month];
  const placementApproved = schedule?.placementApproved === true;
  const assignedCount = schedule
    ? schedule.assignments.filter((assignment) => assignment.soldierId).length
    : 0;
  const missingCount = schedule
    ? schedule.assignments.filter((assignment) => !assignment.soldierId).length
    : 0;

  const approvePlacement = () => {
    if (!schedule || placementApproved) return;
    if (
      missingCount > 0 &&
      !window.confirm(
        `קיימות ${missingCount} משבצות שלא אוישו והן אינן מוצגות בלוח. לאשר את השיבוץ בכל זאת?`,
      )
    ) {
      return;
    }
    onChange((prev) => {
      const current = prev.schedules[month];
      if (!current) return prev;
      return {
        ...prev,
        schedules: {
          ...prev.schedules,
          [month]: { ...current, placementApproved: true },
        },
      };
    });
    notify('השיבוץ אושר');
  };

  const undoPlacement = () => {
    if (!schedule || !placementApproved) return;
    if (!window.confirm('לבטל את אישור השיבוץ?')) return;
    onChange((prev) => {
      const current = prev.schedules[month];
      if (!current) return prev;
      return {
        ...prev,
        schedules: {
          ...prev.schedules,
          [month]: { ...current, placementApproved: false },
        },
      };
    });
    notify('אישור השיבוץ בוטל');
  };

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
          {schedule &&
            (schedule.committed ? (
              <Badge tone="success">החודש אושר</Badge>
            ) : placementApproved ? (
              <Badge tone="success">השיבוץ אושר</Badge>
            ) : (
              <Badge tone="soft">ממתין לאישור</Badge>
            ))}
          {placementApproved ? (
            <Button variant="danger" onClick={undoPlacement}>
              בטל אישור שיבוץ
            </Button>
          ) : (
            <Button
              variant="success"
              onClick={approvePlacement}
              disabled={!schedule || assignedCount === 0}
              title={
                !schedule
                  ? 'אין שיבוץ לחודש זה'
                  : assignedCount === 0
                    ? 'אין תורנויות משובצות לאישור'
                    : undefined
              }
            >
              אשר שיבוץ
            </Button>
          )}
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
