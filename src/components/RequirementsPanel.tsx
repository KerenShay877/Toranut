import { useMemo, useState } from 'react';
import type { AppData, DutyRequirement, RequirementMode } from '../types';
import { lastDayOfMonth } from '../lib/dates';
import { buildDutySlots } from '../lib/slots';
import { removeRequirement, updateRequirement } from '../lib/mutations';
import { newId } from '../lib/utils';
import { DUTY_COLORS, GUARD_DUTY_ID } from '../constants';
import { Badge, Button, Card } from './ui';

interface Props {
  data: AppData;
  month: string;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
  defaultOpen?: boolean;
}

const compactInput =
  'w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:ring-indigo-500/20';

const MODE_LABELS: Record<RequirementMode, string> = {
  daily: 'כל יום',
  block: 'בלוק אחד',
};

export default function RequirementsPanel({
  data,
  month,
  onChange,
  notify,
  defaultOpen = true,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);

  const duties = data.dutyTypes;
  const dutyById = useMemo(() => new Map(duties.map((duty) => [duty.id, duty])), [duties]);

  const requirements = useMemo(
    () =>
      data.requirements
        .filter((requirement) => requirement.month === month)
        .sort(
          (a, b) =>
            a.startDate.localeCompare(b.startDate) ||
            a.endDate.localeCompare(b.endDate) ||
            a.dutyTypeId.localeCompare(b.dutyTypeId),
        ),
    [data.requirements, month],
  );

  const slotCount = useMemo(() => buildDutySlots(data, month).length, [data, month]);

  const addRequirement = () => {
    const duty = duties.find((item) => item.isActive) ?? duties[0];
    if (!duty) {
      notify('אין סוגי תורנות — הוסף קודם תורנות בהגדרות');
      return;
    }
    const start = `${month}-01`;
    const requirement: DutyRequirement = {
      id: newId('requirement'),
      month,
      dutyTypeId: duty.id,
      mode: 'daily',
      startDate: start,
      endDate: lastDayOfMonth(month),
      startTime: duty.defaultStartTime,
      endTime: duty.defaultEndTime,
      quota: 1,
    };
    onChange((prev) => ({
      ...prev,
      requirements: [...prev.requirements, requirement],
    }));
  };

  const addGuardRequirement = () => {
    const duty = duties.find((item) => item.id === GUARD_DUTY_ID);
    if (!duty) return notify('סוג תורנות הגנ״ש לא קיים במערכת');
    onChange((prev) => ({ ...prev, requirements: [...prev.requirements, {
      id: newId('requirement'), month, dutyTypeId: GUARD_DUTY_ID, mode: 'block',
      startDate: `${month}-01`, endDate: lastDayOfMonth(month),
      startTime: duty.defaultStartTime, endTime: duty.defaultEndTime, quota: 1,
    }] }));
    notify('נוספה דרישת הגנ״ש');
  };

  const patch = (requirementId: string, values: Partial<DutyRequirement>) => {
    onChange((prev) => updateRequirement(prev, requirementId, values));
  };

  const duplicate = (requirement: DutyRequirement) => {
    const copy: DutyRequirement = {
      ...requirement,
      id: newId('requirement'),
      endDate: requirement.startDate,
      mode: requirement.mode,
      startTime: requirement.startTime,
      endTime: requirement.endTime,
    };
    onChange((prev) => ({
      ...prev,
      requirements: [...prev.requirements, copy],
    }));
  };

  const remove = (requirement: DutyRequirement) => {
    const duty = dutyById.get(requirement.dutyTypeId);
    if (
      !window.confirm(
        `למחוק את הדרישה ל${duty?.nameHe ?? 'תורנות'}? השיבוצים שנוצרו ממנה יוסרו מהשיבוץ הנוכחי (אם טרם אושר).`,
      )
    ) {
      return;
    }
    onChange((prev) => removeRequirement(prev, requirement.id));
    notify('הדרישה נמחקה — שבץ מחדש כדי לעדכן את הלוח');
  };

  const clearMonth = () => {
    if (requirements.length === 0) return;
    if (!window.confirm('למחוק את כל דרישות התורנות של החודש?')) return;
    const ids = new Set(requirements.map((requirement) => requirement.id));
    onChange((prev) => ({
      ...prev,
      requirements: prev.requirements.filter((requirement) => !ids.has(requirement.id)),
      schedules: Object.fromEntries(
        Object.entries(prev.schedules).map(([key, schedule]) => [
          key,
          schedule.committed
            ? schedule
            : {
                ...schedule,
                assignments: schedule.assignments.filter(
                  (assignment) =>
                    !assignment.requirementId || !ids.has(assignment.requirementId),
                ),
              },
        ]),
      ) as AppData['schedules'],
    }));
    notify('דרישות החודש נוקו');
  };

  return (
    <Card className="p-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-right"
      >
        <div className="flex items-center gap-2">
          <span className="text-lg">🗂️</span>
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              דרישות התורנות של החודש
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              מה צריך אייש בפועל: איזו תורנות, באילו תאריכים, בשעות ובכמה חיילים
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="indigo">דרישות: {requirements.length}</Badge>
          <Badge tone="success">משבצות: {slotCount}</Badge>
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {open ? 'סגירה ▲' : 'פתיחה ▼'}
          </span>
        </div>
      </button>

      {open && (
        <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              רק מה שמופיע כאן נכנס לשיבוץ.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="warning" onClick={addGuardRequirement}>＋ הוספת דרישת הגנ״ש</Button>
              <Button variant="danger" onClick={clearMonth} disabled={requirements.length === 0}>
                נקה חודש
              </Button>
              <Button variant="primary" onClick={addRequirement}>
                ＋ הוספת דרישה
              </Button>
            </div>
          </div>

          {requirements.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center dark:border-slate-700 dark:bg-slate-950/30">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                אין דרישות תורנות לחודש זה
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                הוסיפו שורה לכל תורנות שצריך לאייש.
              </p>
              <Button variant="primary" className="mt-3" onClick={addRequirement}>
                ＋ הוספת דרישה ראשונה
              </Button>
            </div>
          ) : (
            <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full min-w-[880px] text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-100 text-right text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    <th className="px-2 py-2 font-medium">תורנות</th>
                    <th className="px-2 py-2 font-medium">סוג</th>
                    <th className="px-2 py-2 font-medium">מתאריך</th>
                    <th className="px-2 py-2 font-medium">עד תאריך</th>
                    <th className="px-2 py-2 font-medium">משעה</th>
                    <th className="px-2 py-2 font-medium">עד שעה</th>
                    <th className="px-2 py-2 font-medium">חיילים</th>
                    <th className="px-2 py-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {requirements.map((requirement) => {
                    const duty = dutyById.get(requirement.dutyTypeId);
                    const invalidRange = requirement.endDate < requirement.startDate;
                    return (
                      <tr
                        key={requirement.id}
                        className={`border-t border-slate-100 dark:border-slate-800 ${
                          invalidRange ? 'bg-rose-50/70 dark:bg-rose-500/10' : ''
                        }`}
                      >
                        <td className="px-2 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                duty ? DUTY_COLORS[duty.color].dot : 'bg-slate-400'
                              }`}
                            />
                            <select
                              className={`${compactInput} min-w-[8.5rem]`}
                              value={requirement.dutyTypeId}
                              onChange={(event) =>
                                patch(requirement.id, { dutyTypeId: event.target.value })
                              }
                            >
                              {duties
                                .filter(
                                  (item) => item.isActive || item.id === requirement.dutyTypeId,
                                )
                                .map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.nameHe}
                                  </option>
                                ))}
                            </select>
                          </div>
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            className={compactInput}
                            value={requirement.mode}
                            onChange={(event) =>
                              patch(requirement.id, {
                                mode: event.target.value as RequirementMode,
                              })
                            }
                          >
                            <option value="daily">{MODE_LABELS.daily}</option>
                            <option value="block">{MODE_LABELS.block}</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="date"
                            className={compactInput}
                            value={requirement.startDate}
                            onChange={(event) =>
                              patch(requirement.id, { startDate: event.target.value })
                            }
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="date"
                            className={compactInput}
                            value={requirement.endDate}
                            min={requirement.startDate}
                            onChange={(event) =>
                              patch(requirement.id, { endDate: event.target.value })
                            }
                          />
                          {invalidRange && (
                            <p className="mt-0.5 text-[10px] text-rose-600 dark:text-rose-300">
                              תאריך סיום לפני ההתחלה
                            </p>
                          )}
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="time"
                            className={compactInput}
                            value={requirement.startTime}
                            onChange={(event) =>
                              patch(requirement.id, { startTime: event.target.value })
                            }
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="time"
                            className={compactInput}
                            value={requirement.endTime}
                            onChange={(event) =>
                              patch(requirement.id, { endTime: event.target.value })
                            }
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min={1}
                            max={20}
                            className={`${compactInput} w-16`}
                            value={requirement.quota}
                            onChange={(event) => {
                              const value = Number(event.target.value);
                              patch(requirement.id, {
                                quota: Number.isFinite(value)
                                  ? Math.max(1, Math.min(20, Math.floor(value)))
                                  : 1,
                              });
                            }}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              onClick={() => duplicate(requirement)}
                              title="שכפול השורה"
                            >
                              ⧉
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => remove(requirement)}
                              title="מחיקת השורה"
                            >
                              🗑️
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-3 grid gap-2 text-xs text-slate-500 sm:grid-cols-2 dark:text-slate-400">
            <p>
              <strong>כל יום</strong> — משבצת נפרדת לכל תאריך בטווח (תורנות יומית רגילה).
            </p>
            <p>
              <strong>בלוק אחד</strong> — חייל אחד לכל הטווח, למשל ליווי קבלנים. הניקוד
              נספר פעם אחת לבלוק.
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
