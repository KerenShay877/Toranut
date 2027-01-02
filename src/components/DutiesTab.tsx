import { useState } from 'react';
import type { AppData, DutyType, ExemptionTag } from '../types';
import {
  DUTY_COLORS,
  DUTY_COLOR_IDS,
  EXEMPTIONS,
  createDefaultData,
  getDutyColorStyle,
  isCustomDutyColor,
} from '../constants';
import { newId } from '../lib/utils';
import { Badge, Button, Card, Field, Toggle, inputClass } from './ui';
import DutyColorWheelModal from './DutyColorWheelModal';

interface Props {
  data: AppData;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
}

const numberValue = (value: string, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

const textareaClass =
  'w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-6 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-500/20';

export default function DutiesTab({ data, onChange, notify }: Props) {
  const [colorDutyId, setColorDutyId] = useState<string | null>(null);
  const colorDuty = data.dutyTypes.find((duty) => duty.id === colorDutyId) ?? null;

  const updateDuty = (id: string, patch: Partial<DutyType>) => {
    onChange((prev) => ({
      ...prev,
      dutyTypes: prev.dutyTypes.map((duty) => (duty.id === id ? { ...duty, ...patch } : duty)),
    }));
  };

  const addDuty = () => {
    const duty: DutyType = {
      id: newId('duty'),
      nameHe: 'תורנות חדשה',
      pointWeight: 1,
      isNightOrMultiDay: false,
      blockedByExemptions: [],
      requiresValidRange: false,
      isActive: true,
      color: 'slate',
      detailsHe: '',
      defaultStartTime: '08:00',
      defaultEndTime: '17:00',
    };
    onChange((prev) => ({ ...prev, dutyTypes: [...prev.dutyTypes, duty] }));
  };

  const deleteDuty = (duty: DutyType) => {
    const usedInCommitted = Object.values(data.schedules).some(
      (schedule) =>
        schedule.committed &&
        schedule.assignments.some((assignment) => assignment.dutyTypeId === duty.id),
    );
    if (usedInCommitted) {
      notify('לא ניתן למחוק תורנות שמשובצת בחודש שאושר — יש לבטל קודם את אישור הניקוד');
      return;
    }
    if (!window.confirm(`למחוק את "${duty.nameHe}"? השיבוצים שלה בכל החודשים יימחקו.`)) {
      return;
    }
    onChange((prev) => {
      const schedules = Object.fromEntries(
        Object.entries(prev.schedules).map(([month, schedule]) => [
          month,
          {
            ...schedule,
            assignments: schedule.assignments.filter(
              (assignment) => assignment.dutyTypeId !== duty.id,
            ),
          },
        ]),
      ) as AppData['schedules'];

      return {
        ...prev,
        dutyTypes: prev.dutyTypes.filter((item) => item.id !== duty.id),
        requirements: prev.requirements.filter(
          (requirement) => requirement.dutyTypeId !== duty.id,
        ),
        schedules,
      };
    });
    notify('התורנות נמחקה');
  };

  const toggleBlocked = (duty: DutyType, tag: ExemptionTag) => {
    const blocked = duty.blockedByExemptions.includes(tag)
      ? duty.blockedByExemptions.filter((item) => item !== tag)
      : [...duty.blockedByExemptions, tag];
    updateDuty(duty.id, { blockedByExemptions: blocked });
  };

  const resetAll = () => {
    if (!window.confirm('לאפס את כל הנתונים? כל החיילים, השיבוצים והאילוצים יימחקו.')) return;
    if (!window.confirm('פעולה זו אינה ניתנת לשחזור. להמשיך באיפוס מלא?')) return;
    onChange(() => createDefaultData());
    notify('המערכת אופסה');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            הגדרות תורנויות והקצאות
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            לכל תורנות: ניקוד, שעות ברירת מחדל, צבע ופרטי התורנות שמופיעים בכרטיס.
            הכמויות והתאריכים נקבעים בכל חודש בהגדרות השיבוץ. תורנויות בסופש (שישי–שבת)
            מזכות ב־1.5 מהניקוד הרגיל, למעט הגנ״ש.
          </p>
        </div>
        <Button variant="primary" onClick={addDuty}>
          ＋ הוסף תורנות
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {data.dutyTypes.map((duty) => {
          const colors = getDutyColorStyle(duty.color);
          const customSelected = isCustomDutyColor(duty.color);
          return (
            <Card key={duty.id} className={duty.isActive ? '' : 'opacity-60'}>
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="flex min-w-0 grow items-center gap-2">
                  <span
                    className={`h-3 w-3 shrink-0 rounded-full ${colors.dot}`}
                    style={colors.vars}
                  />
                  <input
                    value={duty.nameHe}
                    onChange={(event) => updateDuty(duty.id, { nameHe: event.target.value })}
                    className="w-full rounded-lg border border-transparent px-1 py-0.5 text-lg font-bold text-slate-800 outline-none transition hover:border-slate-200 focus:border-indigo-400 dark:text-slate-100 dark:hover:border-slate-700 dark:focus:border-indigo-500"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <input
                      type="checkbox"
                      className="accent-indigo-600"
                      checked={duty.isActive}
                      onChange={(event) =>
                        updateDuty(duty.id, { isActive: event.target.checked })
                      }
                    />
                    פעילה
                  </label>
                  <Button variant="ghost" onClick={() => deleteDuty(duty)} aria-label="מחיקה">
                    🗑️
                  </Button>
                </div>
              </div>

              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                {DUTY_COLOR_IDS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    title={DUTY_COLORS[color].labelHe}
                    aria-label={`צבע ${DUTY_COLORS[color].labelHe}`}
                    aria-pressed={duty.color === color}
                    onClick={() => updateDuty(duty.id, { color })}
                    className={`h-6 w-6 rounded-full transition hover:scale-110 ${DUTY_COLORS[color].dot} ${
                      duty.color === color
                        ? `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 ${DUTY_COLORS[color].ring}`
                        : ''
                    }`}
                  />
                ))}
                <button
                  type="button"
                  title="גלגלת צבעים — בחירת צבע חופשי"
                  aria-label="פתיחת גלגלת צבעים לבחירת צבע חופשי"
                  aria-pressed={customSelected}
                  onClick={() => setColorDutyId(duty.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition hover:scale-105 ${
                    customSelected
                      ? colors.ring
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                  style={customSelected ? colors.vars : undefined}
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 rounded-full border border-slate-300/70"
                    style={{
                      background: customSelected
                        ? colors.hex
                        : 'conic-gradient(from 90deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                    }}
                  />
                  🎨 גלגלת צבעים
                </button>
                <span className="ms-1 text-[11px] text-slate-400 dark:text-slate-500">
                  צבע ביומן{customSelected ? ` · ${colors.hex}` : ''}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Field label="משקל ניקוד">
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    className={inputClass}
                    value={duty.pointWeight}
                    onChange={(event) =>
                      updateDuty(duty.id, { pointWeight: numberValue(event.target.value) })
                    }
                  />
                </Field>
                <Field label="משעה (ברירת מחדל)">
                  <input
                    type="time"
                    className={inputClass}
                    value={duty.defaultStartTime}
                    onChange={(event) =>
                      updateDuty(duty.id, { defaultStartTime: event.target.value })
                    }
                  />
                </Field>
                <Field label="עד שעה (ברירת מחדל)">
                  <input
                    type="time"
                    className={inputClass}
                    value={duty.defaultEndTime}
                    onChange={(event) =>
                      updateDuty(duty.id, { defaultEndTime: event.target.value })
                    }
                  />
                </Field>
              </div>

              <div className="mt-3">
                <Field
                  label="פרטי התורנות"
                  hint="מיקום, ציוד, דיווח ואיש קשר — מוצג בכרטיס התורנות."
                >
                  <textarea
                    rows={4}
                    className={textareaClass}
                    value={duty.detailsHe}
                    placeholder={'מיקום: ...\nציוד: ...\nדיווח: ...\nאיש קשר: ...'}
                    onChange={(event) =>
                      updateDuty(duty.id, { detailsHe: event.target.value })
                    }
                  />
                </Field>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    className="accent-indigo-600"
                    checked={duty.isNightOrMultiDay}
                    onChange={(event) =>
                      updateDuty(duty.id, { isNightOrMultiDay: event.target.checked })
                    }
                  />
                  לילה / מחייב מנוחה
                </label>
                {duty.isNightOrMultiDay && <Badge tone="indigo">🌙 מנוחה</Badge>}
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    className="accent-indigo-600"
                    checked={duty.requiresValidRange}
                    onChange={(event) =>
                      updateDuty(duty.id, { requiresValidRange: event.target.checked })
                    }
                  />
                  נושאת נשק — דורשת מטווח בתוקף (אזהרה בלבד)
                </label>
                {duty.requiresValidRange && <Badge tone="soft">🎯 מטווח בתוקף</Badge>}
                <Badge tone="info">
                  🕒{' '}
                  <span dir="ltr" className="inline-block">
                    {duty.defaultStartTime}–{duty.defaultEndTime}
                  </span>
                </Badge>
              </div>

              <div className="mt-3">
                <span className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  פטורים שחוסמים שיבוץ לתורנות:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {EXEMPTIONS.map((exemption) => {
                    const blocked = duty.blockedByExemptions.includes(exemption.id);
                    return (
                      <button
                        key={exemption.id}
                        type="button"
                        title={exemption.descriptionHe}
                        onClick={() => toggleBlocked(duty, exemption.id)}
                        className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                          blocked
                            ? 'border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200'
                            : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500 dark:hover:bg-slate-800'
                        }`}
                      >
                        {blocked ? '⛔ ' : ''}
                        {exemption.labelHe}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                  חייל עם פטור מסומן לא ישובץ לתורנות זו.
                </p>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <h3 className="mb-3 text-lg font-bold text-slate-800 dark:text-slate-100">
          הגדרות שיבוץ
        </h3>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <Field label="ניקוד התחלתי לחייל חדש" hint="ברירת המחדל לניקוד של חייל שנוסף">
              <input
                type="number"
                step={0.5}
                className={inputClass}
                value={data.settings.pointsBaseline}
                onChange={(event) =>
                  onChange((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      pointsBaseline: numberValue(event.target.value),
                    },
                  }))
                }
              />
            </Field>
            <Toggle
              checked={data.settings.enforceNoConsecutiveDays}
              onChange={(value) =>
                onChange((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, enforceNoConsecutiveDays: value },
                }))
              }
              label="מנע שיבוץ בימים עוקבים"
              description="כאשר מופעל, חייל לא יקבל תורנות ביום שלמחרת תורנות קודמת."
            />
          </div>

          <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-400/30 dark:bg-rose-500/10">
            <h4 className="mb-1 text-sm font-bold text-rose-800 dark:text-rose-200">
              אזור רגיש
            </h4>
            <p className="mb-2 text-xs text-rose-700 dark:text-rose-300">
              הפעולה כאן מאפסת את כל הנתונים במערכת.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" onClick={resetAll}>
                איפוס מלא
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {colorDuty && (
        <DutyColorWheelModal
          dutyName={colorDuty.nameHe}
          initialColor={colorDuty.color}
          onSave={(hex) => {
            updateDuty(colorDuty.id, { color: hex });
            setColorDutyId(null);
            notify('צבע התורנות עודכן');
          }}
          onClose={() => setColorDutyId(null)}
        />
      )}
    </div>
  );
}
