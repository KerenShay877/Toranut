import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppData,
  PreferenceLevel,
  Soldier,
  SoldierDocument,
  SoldierRequest,
} from '../types';
import { DUTY_COLORS, EXEMPTIONS, GUARD_DUTY_ID } from '../constants';
import {
  daysBetween,
  formatHebrewDate,
  formatHebrewMonth,
  formatShortDate,
  getMonthDates,
  todayKey,
  weekdayOf,
} from '../lib/dates';
import { blockLength, groupConstraintDays } from '../lib/constraints';
import type { ConstraintBlock } from '../lib/constraints';
import {
  MAX_DOCUMENTS_PER_REQUEST,
  MAX_UPLOAD_MB,
  documentSizeLabel,
  fileToDocument,
  openDocument,
} from '../lib/documents';
import { isRemoteEnabled } from '../lib/supabase';
import { uploadSoldierDocument } from '../services/documentStorage';
import { assignmentEnd, isInGrace } from '../lib/slots';
import { Badge, Button, Card, inputClass } from './ui';

const WEEKDAY_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];

interface Props {
  data: AppData;
  month: string;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
  onLogout: () => void;
}

/** Free text + documents for one request (exemptions or ת"ש). */
function RequestEditor({
  title,
  description,
  placeholder,
  request,
  onUpdate,
  notify,
}: {
  title: string;
  description: string;
  placeholder: string;
  request: SoldierRequest;
  onUpdate: (patch: Partial<SoldierRequest>) => void;
  notify: (message: string) => void;
}) {
  const [text, setText] = useState(request.text);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(request.text);
  }, [request.text]);

  const saveText = () => {
    onUpdate({ text: text.trim(), updatedAt: new Date().toISOString() });
    notify('הבקשה נשמרה — המנהל יראה אותה');
  };

  const addFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const room = MAX_DOCUMENTS_PER_REQUEST - request.documents.length;
    if (room <= 0) {
      notify(`אפשר לצרף עד ${MAX_DOCUMENTS_PER_REQUEST} קבצים לבקשה`);
      return;
    }
    setBusy(true);
    try {
      const added: SoldierDocument[] = [];
      for (const file of files.slice(0, room)) {
        added.push(
          await fileToDocument(file, isRemoteEnabled ? uploadSoldierDocument : undefined),
        );
      }
      onUpdate({
        documents: [...request.documents, ...added],
        updatedAt: new Date().toISOString(),
      });
      notify(added.length === 1 ? 'הקובץ צורף לבקשה' : `${added.length} קבצים צורפו לבקשה`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'לא ניתן לצרף את הקובץ');
    } finally {
      setBusy(false);
    }
  };

  const removeDocument = (documentId: string) => {
    onUpdate({
      documents: request.documents.filter((document) => document.id !== documentId),
      updatedAt: new Date().toISOString(),
    });
    notify('המסמך הוסר');
  };

  const dirty = text !== request.text;

  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</h4>
      <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">{description}</p>

      <textarea
        rows={3}
        className={inputClass}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
      />

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant={dirty ? 'primary' : 'secondary'} onClick={saveText} disabled={!dirty}>
          שמירת הבקשה
        </Button>
        <Button
          onClick={() => fileInput.current?.click()}
          disabled={busy || request.documents.length >= MAX_DOCUMENTS_PER_REQUEST}
        >
          {busy ? 'מעלה…' : '📎 צירוף מסמך'}
        </Button>
        <span className="text-[11px] text-slate-400 dark:text-slate-500">
          עד {MAX_DOCUMENTS_PER_REQUEST} קבצים, עד {MAX_UPLOAD_MB}MB לקובץ
        </span>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            void addFiles(files);
          }}
        />
      </div>

      {request.documents.length > 0 && (
        <ul className="mt-2 space-y-1">
          {request.documents.map((document) => (
            <li
              key={document.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1 text-xs dark:bg-slate-800/60"
            >
              <button
                type="button"
                onClick={() => void openDocument(document)}
                className="truncate text-right font-medium text-indigo-700 underline decoration-dotted hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
              >
                📎 {document.name}
              </button>
              <span className="shrink-0 text-slate-400 dark:text-slate-500">
                {documentSizeLabel(document)}
              </span>
              <button
                type="button"
                onClick={() => removeDocument(document.id)}
                className="shrink-0 text-rose-600 hover:underline dark:text-rose-300"
              >
                הסרה
              </button>
            </li>
          ))}
        </ul>
      )}

      {request.updatedAt && (
        <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
          עודכן {formatHebrewDate(request.updatedAt.slice(0, 10))}
        </p>
      )}
    </div>
  );
}

/** One run of consecutive constrained days and its reason. */
function ConstraintReasonEditor({
  block,
  onSave,
  onRemove,
}: {
  block: ConstraintBlock;
  onSave: (reason: string) => void;
  onRemove: () => void;
}) {
  const [value, setValue] = useState(block.reason);
  const length = blockLength(block);

  useEffect(() => {
    setValue(block.reason);
  }, [block.reason, block.start]);

  const label =
    length === 1
      ? formatHebrewDate(block.start)
      : `${formatShortDate(block.start)}–${formatShortDate(block.end)} · ${length} ימים`;

  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-2 dark:border-rose-400/30 dark:bg-rose-500/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-rose-800 dark:text-rose-200">{label}</span>
        <button
          type="button"
          onClick={onRemove}
          className="text-xs font-medium text-rose-700 underline decoration-dotted hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-100"
        >
          הסרת האילוץ
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          className={`${inputClass} grow`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder='סיבת האילוץ — למשל: חופשה בחו"ל'
        />
        <Button
          onClick={() => onSave(value)}
          disabled={value.trim() === block.reason.trim()}
        >
          שמירה
        </Button>
      </div>
    </div>
  );
}

export default function MyAreaTab({ data, month, onChange, notify, onLogout }: Props) {
  const soldier =
    data.soldiers.find((item) => item.id === data.settings.currentSoldierId) ?? null;

  const dates = useMemo(() => getMonthDates(month), [month]);
  const today = todayKey();

  const constraintsByDate = useMemo(() => {
    const map = new Map<string, string | undefined>();
    if (!soldier) return map;
    for (const constraint of data.constraints) {
      if (constraint.soldierId === soldier.id && constraint.month === month) {
        map.set(constraint.date, constraint.reason);
      }
    }
    return map;
  }, [data.constraints, soldier, month]);

  const blocks = useMemo(
    () =>
      groupConstraintDays(
        [...constraintsByDate.entries()].map(([date, reason]) => ({ date, reason })),
      ),
    [constraintsByDate],
  );

  const myAssignments = useMemo(() => {
    if (!soldier) return [];
    const schedule = data.schedules[month];
    if (!schedule) return [];
    return schedule.assignments
      .filter((assignment) => assignment.soldierId === soldier.id)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [data.schedules, soldier, month]);

  if (!soldier) {
    return (
      <Card className="text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          החשבון אינו מחובר. התחברו מחדש מהכפתור בסרגל העליון.
        </p>
      </Card>
    );
  }

  const updateSoldier = (patch: Partial<Soldier>) => {
    onChange((prev) => ({
      ...prev,
      soldiers: prev.soldiers.map((item) =>
        item.id === soldier.id ? { ...item, ...patch } : item,
      ),
    }));
  };

  const updateRequest = (
    key: 'exemptionRequest' | 'serviceRequest',
    patch: Partial<SoldierRequest>,
  ) => {
    onChange((prev) => ({
      ...prev,
      soldiers: prev.soldiers.map((item) =>
        item.id === soldier.id ? { ...item, [key]: { ...item[key], ...patch } } : item,
      ),
    }));
  };

  const toggleConstraint = (date: string) => {
    onChange((prev) => {
      const exists = prev.constraints.some(
        (constraint) => constraint.soldierId === soldier.id && constraint.date === date,
      );
      return {
        ...prev,
        constraints: exists
          ? prev.constraints.filter(
              (constraint) =>
                !(constraint.soldierId === soldier.id && constraint.date === date),
            )
          : [...prev.constraints, { month: date.slice(0, 7), soldierId: soldier.id, date }],
      };
    });
  };

  const setBlockReason = (blockDates: string[], reason: string) => {
    const trimmed = reason.trim();
    onChange((prev) => ({
      ...prev,
      constraints: prev.constraints.map((constraint) =>
        constraint.soldierId === soldier.id && blockDates.includes(constraint.date)
          ? { ...constraint, reason: trimmed || undefined }
          : constraint,
      ),
    }));
    notify(trimmed ? 'סיבת האילוץ נשמרה' : 'סיבת האילוץ נמחקה');
  };

  const removeBlock = (blockDates: string[]) => {
    onChange((prev) => ({
      ...prev,
      constraints: prev.constraints.filter(
        (constraint) =>
          !(constraint.soldierId === soldier.id && blockDates.includes(constraint.date)),
      ),
    }));
    notify(
      blockDates.length === 1 ? 'האילוץ הוסר' : `${blockDates.length} ימי אילוץ הוסרו`,
    );
  };

  const setPreference = (dutyTypeId: string, level: PreferenceLevel | null) => {
    const preferences = { ...soldier.preferences };
    if (level) preferences[dutyTypeId] = level;
    else delete preferences[dutyTypeId];
    updateSoldier({ preferences });
  };

  const editableDuties = data.dutyTypes.filter(
    (duty) => duty.isActive && duty.id !== GUARD_DUTY_ID,
  );

  const approvedExemptions = EXEMPTIONS.filter((exemption) =>
    soldier.exemptions.includes(exemption.id),
  );

  const daysLeft = soldier.graceUntil
    ? Math.max(0, daysBetween(today, soldier.graceUntil))
    : 0;

  const cells: (string | null)[] = [];
  if (dates.length > 0) {
    for (let index = 0; index < weekdayOf(dates[0]!); index += 1) cells.push(null);
    cells.push(...dates);
    while (cells.length % 7 !== 0) cells.push(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            האזור שלי — {soldier.fullName}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            כאן ממלאים אילוצים, בקשות לפטורים ולת״ש והעדפות. השיבוץ האוטומטי מתחשב בהם.
          </p>
        </div>
        <Button variant="ghost" onClick={onLogout}>
          יציאה
        </Button>
      </div>

      {isInGrace(soldier, today) && soldier.graceUntil && (
        <Card className="border-indigo-200 bg-gradient-to-l from-indigo-50 to-white dark:border-indigo-400/30 dark:from-indigo-500/10 dark:to-slate-900/70">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  אתה חייל חדש
                </h3>
                <Badge tone="indigo">תקופת חסד</Badge>
              </div>
              <p className="mt-1 text-sm text-indigo-900 dark:text-indigo-100">
                עד {formatHebrewDate(soldier.graceUntil)} תשובץ לתורנות רק כשאין חייל אחר
                זמין.
              </p>
              <p className="mt-1 text-xs text-indigo-700/80 dark:text-indigo-200/80">
                אחרי התאריך הזה תיכנס לרשימה הרגילה, והשיבוץ האוטומטי יתחשב בך כמו בכל חייל.
              </p>
            </div>
            <div className="rounded-xl bg-white/80 px-3 py-2 text-center shadow-sm dark:bg-slate-900/60">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-indigo-700 dark:text-indigo-200">
                {daysLeft}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                {daysLeft === 0 ? 'היום האחרון' : daysLeft === 1 ? 'יום' : 'ימים'}
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
            האילוצים שלי — {formatHebrewMonth(month)}
          </h3>
          <Badge tone={constraintsByDate.size > 0 ? 'hard' : 'info'}>
            {constraintsByDate.size === 0
              ? 'אין אילוצים'
              : constraintsByDate.size === 1
                ? 'יום אחד מסומן'
                : `${constraintsByDate.size} ימים מסומנים`}
          </Badge>
        </div>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          לחיצה על יום מסמנת אותו כלא זמין. למטה אפשר
          לכתוב סיבה לכל רצף ימים מסומן.
        </p>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
          {WEEKDAY_LETTERS.map((letter) => (
            <div key={letter} className="py-1">
              {letter}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {cells.map((date, index) => {
            if (!date) return <div key={`blank-${index}`} />;
            const reason = constraintsByDate.get(date);
            const marked = constraintsByDate.has(date);
            const isToday = date === today;
            return (
              <button
                key={date}
                type="button"
                aria-pressed={marked}
                onClick={() => toggleConstraint(date)}
                title={`${formatHebrewDate(date)}${
                  reason ? ` — ${reason}` : marked ? ' — לא זמין' : ''
                }`}
                className={`relative flex min-h-[3rem] flex-col items-center justify-center overflow-hidden rounded-xl border px-1 py-1 text-center transition sm:min-h-[3.25rem] ${
                  marked
                    ? 'border-rose-500 bg-rose-500 text-white shadow-md shadow-rose-500/25 hover:bg-rose-600 dark:border-rose-400 dark:bg-rose-600 dark:hover:bg-rose-500'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-rose-400/50 dark:hover:bg-rose-500/10'
                } ${
                  isToday && !marked
                    ? 'ring-2 ring-indigo-400/70 ring-offset-1 dark:ring-offset-slate-950'
                    : ''
                }`}
              >
                {marked && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center text-[2.6rem] font-black leading-none text-white/25"
                  >
                    ✕
                  </span>
                )}
                <span className="relative text-sm font-bold">{Number(date.slice(-2))}</span>
                {marked && reason && (
                  <span className="relative mt-0.5 w-full truncate text-[10px] font-semibold text-white/90">
                    {reason}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {blocks.length > 0 && (
          <div className="mt-4 space-y-2">
            <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">
              למה לא זמין?
            </h4>
            {blocks.map((block) => (
              <ConstraintReasonEditor
                key={`${block.start}-${block.reason}`}
                block={block}
                onSave={(reason) => setBlockReason(block.dates, reason)}
                onRemove={() => removeBlock(block.dates)}
              />
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="mb-1 text-base font-bold text-slate-800 dark:text-slate-100">
          מטווחים ואימונים
        </h3>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          כאן יופיעו המטווחים והאימונים שלך לפני תורנויות נשק.
        </p>
        <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center dark:border-slate-700">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            אין מטווחים או אימונים להצגה
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            המידע יוזן על ידי המנהל ויופיע כאן.
          </p>
        </div>
      </Card>

      <Card>
        <h3 className="mb-1 text-base font-bold text-slate-800 dark:text-slate-100">
          בקשת פטורים
        </h3>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          כתוב מה אתה מבקש וצרף מסמכים. המנהל בודק את הבקשה וקובע אילו פטורים מאושרים.
        </p>

        <RequestEditor
          title="מה אתה מבקש?"
          description="פרט את הפטור המבוקש ואת הסיבה. אפשר לצרף אישור רפואי או מסמך אחר."
          placeholder='לדוגמה: פטור מהגנ"ש בגלל בעיית ברך, אישור רופא מצורף'
          request={soldier.exemptionRequest}
          onUpdate={(patch) => updateRequest('exemptionRequest', patch)}
          notify={notify}
        />

        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-400/30 dark:bg-emerald-500/10">
          <span className="block text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            הפטורים שאושרו לך
          </span>
          <span className="block text-[11px] text-emerald-800/80 dark:text-emerald-200/80">
            נקבע על ידי המנהל
          </span>
          {approvedExemptions.length === 0 ? (
            <p className="mt-2 text-sm text-emerald-900/80 dark:text-emerald-100/80">
              המנהל טרם קבע פטורים.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1">
              {approvedExemptions.map((exemption) => (
                <Badge key={exemption.id} tone="hard">
                  {exemption.labelHe}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Card>
        <h3 className="mb-1 text-base font-bold text-slate-800 dark:text-slate-100">
          בקשת ת״ש (תנאי שירות)
        </h3>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          בקשה לתנאי שירות — כמו בקשת פטור: פירוט ומסמכים, והמנהל קובע מה מאושר.
        </p>

        <RequestEditor
          title="אילו תנאי שירות אתה מבקש?"
          description="פרט את הבקשה וצרף מסמכים תומכים."
          placeholder='לדוגמה: הקלות בשמירות בגלל לימודים'
          request={soldier.serviceRequest}
          onUpdate={(patch) => updateRequest('serviceRequest', patch)}
          notify={notify}
        />

        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-400/30 dark:bg-emerald-500/10">
          <span className="block text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            תנאי השירות שנקבעו לך
          </span>
          <span className="block text-[11px] text-emerald-800/80 dark:text-emerald-200/80">
            נקבע על ידי המנהל
          </span>
          {soldier.serviceConditions.trim() ? (
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-emerald-900 dark:text-emerald-100">
              {soldier.serviceConditions}
            </p>
          ) : (
            <p className="mt-2 text-sm text-emerald-900/80 dark:text-emerald-100/80">
              המנהל טרם קבע תנאי שירות.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <h3 className="mb-1 text-base font-bold text-slate-800 dark:text-slate-100">
          ההעדפות שלי
        </h3>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          השיבוץ נותן עדיפות לתורנויות שמסומנות כמועדפות.
        </p>
        <div className="space-y-2">
          {editableDuties.map((duty) => {
            const level = soldier.preferences[duty.id];
            return (
              <div
                key={duty.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700"
              >
                <span className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <span className={`h-2.5 w-2.5 rounded-full ${DUTY_COLORS[duty.color].dot}`} />
                  {duty.nameHe}
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setPreference(duty.id, level === 'prefer' ? null : 'prefer')}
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
                    onClick={() => setPreference(duty.id, null)}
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
                    onClick={() => setPreference(duty.id, level === 'avoid' ? null : 'avoid')}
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
      </Card>

      <Card>
        <h3 className="mb-3 text-base font-bold text-slate-800 dark:text-slate-100">
          התורנויות שלי — {formatHebrewMonth(month)}
        </h3>
        {myAssignments.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            אין תורנויות משובצות בחודש זה.
          </p>
        ) : (
          <ul className="space-y-2">
            {myAssignments.map((assignment) => {
              const duty = data.dutyTypes.find((item) => item.id === assignment.dutyTypeId);
              if (!duty) return null;
              const colors = DUTY_COLORS[duty.color];
              return (
                <li
                  key={assignment.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${colors.soft}`}
                >
                  <span className="font-semibold">{duty.nameHe}</span>
                  <span className="text-sm">
                    <span dir="ltr" className="inline-block">
                      {formatHebrewDate(assignment.date)}
                      {assignmentEnd(assignment) !== assignment.date
                        ? ` – ${formatHebrewDate(assignmentEnd(assignment))}`
                        : ''}
                    </span>
                  </span>
                  <span dir="ltr" className="text-sm font-medium">
                    {assignment.startTime ?? duty.defaultStartTime}–
                    {assignment.endTime ?? duty.defaultEndTime}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
