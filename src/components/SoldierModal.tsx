import { useState } from 'react';
import type {
  AppData,
  ExemptionTag,
  PreferenceLevel,
  Soldier,
  SoldierRequest,
} from '../types';
import { DUTY_COLORS, EXEMPTIONS, GUARD_DUTY_ID, defaultGraceUntil } from '../constants';
import { formatHebrewDate } from '../lib/dates';
import { documentSizeLabel, openDocument } from '../lib/documents';
import { isInGrace } from '../lib/slots';
import { isRemoteEnabled } from '../lib/supabase';
import { Badge, Button, Field, Modal, inputClass } from './ui';

/** Read-only view of a request the soldier filed from his own area. */
function RequestSummary({ title, request }: { title: string; request: SoldierRequest }) {
  const hasText = request.text.trim().length > 0;
  const hasDocuments = request.documents.length > 0;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          {title}
        </span>
        {request.updatedAt && (
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            נשלח {formatHebrewDate(request.updatedAt.slice(0, 10))}
          </span>
        )}
      </div>
      {!hasText && !hasDocuments ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">החייל לא שלח בקשה.</p>
      ) : (
        <>
          {hasText && (
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-200">
              {request.text}
            </p>
          )}
          {hasDocuments && (
            <ul className="mt-2 space-y-1">
              {request.documents.map((document) => (
                <li key={document.id}>
                  <button
                    type="button"
                    onClick={() => void openDocument(document)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 underline decoration-dotted hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
                  >
                    📎 {document.name} ({documentSizeLabel(document)})
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

interface Props {
  data: AppData;
  soldier: Soldier;
  isNew: boolean;
  onClose: () => void;
  onSave: (soldier: Soldier) => void;
  onDelete?: (soldier: Soldier) => void;
}

export default function SoldierModal({
  data,
  soldier,
  isNew,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const [editing, setEditing] = useState<Soldier>({
    ...soldier,
    exemptions: [...soldier.exemptions],
    preferences: { ...soldier.preferences },
  });
  const [error, setError] = useState('');

  const save = () => {
    if (!editing.fullName.trim()) {
      setError('יש להזין שם חייל');
      return;
    }
    const personalNumber = editing.personalNumber.replace(/\D/g, '');
    if (personalNumber.length < 4) {
      setError('המספר האישי חייב להכיל לפחות 4 ספרות');
      return;
    }
    if (
      data.soldiers.some(
        (item) => item.id !== editing.id && item.personalNumber === personalNumber,
      )
    ) {
      setError('המספר האישי הזה כבר משויך לחייל אחר');
      return;
    }
    if (!isRemoteEnabled && editing.password.trim().length < 4) {
      setError('הסיסמה חייבת להכיל לפחות 4 תווים');
      return;
    }
    onSave({
      ...editing,
      fullName: editing.fullName.trim(),
      personalNumber,
      // With a shared server the password lives in Supabase Auth only.
      password: isRemoteEnabled ? '' : editing.password.trim(),
    });
  };

  const grace = isInGrace(editing);

  return (
    <Modal
      title={isNew ? 'הוספת חייל' : `עריכת ${soldier.fullName || 'חייל'}`}
      subtitle="פטורים, העדפות, תקופת חסד וחשבון כניסה"
      onClose={onClose}
      wide
      footer={
        <>
          {!isNew && onDelete && (
            <Button variant="danger" onClick={() => onDelete(editing)}>
              מחיקת חייל
            </Button>
          )}
          <Button onClick={onClose}>ביטול</Button>
          <Button variant="primary" onClick={save}>
            שמור
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200">
            {error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="שם מלא">
            <input
              className={inputClass}
              value={editing.fullName}
              onChange={(event) => setEditing({ ...editing, fullName: event.target.value })}
              placeholder="לדוגמה: יוסי כהן"
              autoFocus
            />
          </Field>
          <Field label="ניקוד נוכחי" hint="ניתן לעדכן ידנית בכל עת">
            <input
              className={inputClass}
              type="number"
              step="0.5"
              value={editing.points}
              onChange={(event) =>
                setEditing({ ...editing, points: Number(event.target.value) || 0 })
              }
            />
          </Field>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-400/30 dark:bg-indigo-500/10">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              חשבון כניסה
            </span>
            <Badge tone="indigo">החייל מתחבר איתו לאתר</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="מספר אישי" hint="לפחות 4 ספרות; משמש כשם המשתמש">
              <input
                className={`${inputClass} text-left`}
                dir="ltr"
                inputMode="numeric"
                value={editing.personalNumber}
                onChange={(event) =>
                  setEditing({ ...editing, personalNumber: event.target.value })
                }
              />
            </Field>
            {isRemoteEnabled ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                הסיסמה אינה נשמרת באתר. את החשבון יוצרים בלשונית <b>כניסה</b>, והסיסמה
                הראשונית היא המספר האישי.
              </div>
            ) : (
              <Field label="סיסמה" hint="סיסמה ראשונית היא בדרך כלל המספר האישי">
                <input
                  className={`${inputClass} text-left`}
                  dir="ltr"
                  value={editing.password}
                  onChange={(event) => setEditing({ ...editing, password: event.target.value })}
                  autoComplete="off"
                />
              </Field>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              תקופת חסד — חודש ראשון
            </span>
            {grace ? (
              <Badge tone="indigo">🌱 חייל חדש</Badge>
            ) : (
              <Badge tone="success">משובץ כרגיל</Badge>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <Field
              label="סוף תקופת החסד"
              hint={
                editing.graceUntil
                  ? `עד ${formatHebrewDate(editing.graceUntil)} החייל ישובץ רק אם אין חלופה`
                  : 'ללא תקופת חסד — החייל משובץ כרגיל'
              }
            >
              <input
                type="date"
                className={inputClass}
                value={editing.graceUntil ?? ''}
                onChange={(event) =>
                  setEditing({ ...editing, graceUntil: event.target.value || null })
                }
              />
            </Field>
            <Button onClick={() => setEditing({ ...editing, graceUntil: defaultGraceUntil() })}>
              עד סוף החודש
            </Button>
            <Button
              variant="ghost"
              onClick={() => setEditing({ ...editing, graceUntil: null })}
              disabled={!editing.graceUntil}
            >
              נקה
            </Button>
          </div>
          {editing.graceUntil && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              בתקופת החסד החייל מופיע בלשונית חיילים חדשים ומשובץ רק כשאין חייל אחר
              זמין.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-400/30 dark:bg-indigo-500/10">
          <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
            בקשות מהחייל
          </span>
          <div className="space-y-2">
            <RequestSummary title="בקשת פטורים" request={editing.exemptionRequest} />
            <RequestSummary title='בקשת ת"ש' request={editing.serviceRequest} />
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
            פטורים שנקבעו
          </span>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
            החייל מבקש פטורים באזור האישי; כאן קובעים מה מאושר בפועל. חייל עם פטור לא
            ישובץ לתורנות שדורשת אותו.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {EXEMPTIONS.map((exemption) => {
              const checked = editing.exemptions.includes(exemption.id);
              return (
                <label
                  key={exemption.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                    checked
                      ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-100'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-1 accent-rose-600"
                    checked={checked}
                    onChange={() => {
                      const tag: ExemptionTag = exemption.id;
                      setEditing({
                        ...editing,
                        exemptions: checked
                          ? editing.exemptions.filter((item) => item !== tag)
                          : [...editing.exemptions, tag],
                      });
                    }}
                  />
                  <span>
                    <span className="block font-medium">{exemption.labelHe}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {exemption.descriptionHe}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <Field
            label='תנאי שירות (ת"ש) שנקבעו'
            hint="החייל רואה את הטקסט הזה באזור האישי. הבקשה עצמה מופיעה למעלה."
          >
            <textarea
              rows={3}
              className={inputClass}
              value={editing.serviceConditions}
              onChange={(event) =>
                setEditing({ ...editing, serviceConditions: event.target.value })
              }
              placeholder='לדוגמה: פטור מש"מ, הקלות בשמירות'
            />
          </Field>
        </div>

        <div>
          <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
            העדפות תורנויות
          </span>
          <div className="space-y-2">
            {data.dutyTypes
              .filter((duty) => duty.id !== GUARD_DUTY_ID)
              .map((duty) => {
                const level = editing.preferences[duty.id];
              const setLevel = (next: PreferenceLevel | null) => {
                const preferences = { ...editing.preferences };
                if (next) preferences[duty.id] = next;
                else delete preferences[duty.id];
                setEditing({ ...editing, preferences });
              };
              return (
                <div
                  key={duty.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700"
                >
                  <span className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full ${DUTY_COLORS[duty.color].dot}`}
                    />
                    {duty.nameHe}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setLevel(level === 'prefer' ? null : 'prefer')}
                      className={`rounded-lg border px-2 py-1 text-xs transition ${
                        level === 'prefer'
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200'
                          : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      👍 מעדיף
                    </button>
                    <button
                      type="button"
                      onClick={() => setLevel(null)}
                      className={`rounded-lg border px-2 py-1 text-xs transition ${
                        !level
                          ? 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                          : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      רגיל
                    </button>
                    <button
                      type="button"
                      onClick={() => setLevel(level === 'avoid' ? null : 'avoid')}
                      className={`rounded-lg border px-2 py-1 text-xs transition ${
                        level === 'avoid'
                          ? 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200'
                          : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      👎 מעדיף להימנע
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            className="accent-indigo-600"
            checked={editing.isActive}
            onChange={() => setEditing({ ...editing, isActive: !editing.isActive })}
          />
          חייל פעיל (נכלל בשיבוץ)
        </label>

        {isInGrace(editing) && (
          <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200">
            החייל בתקופת חסד. ניתן לסיים את התקופה מוקדם על ידי ניקוי תאריך סוף החסד.
          </p>
        )}
      </div>
    </Modal>
  );
}
