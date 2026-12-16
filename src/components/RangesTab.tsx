import { useMemo, useState } from 'react';
import type { AppData, RangeEvent } from '../types';
import { formatDateRange, formatHebrewMonth } from '../lib/dates';
import { newId } from '../lib/utils';
import { Badge, Button, Card, Field, Modal, inputClass } from './ui';

interface Props {
  data: AppData;
  month: string;
  canEdit: boolean;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
}

type Draft = Omit<RangeEvent, 'id'>;

const KIND_LABELS: Record<RangeEvent['kind'], string> = {
  range: 'מטווח',
  training: 'אימון',
};

function emptyDraft(month: string): Draft {
  return {
    nameHe: '',
    kind: 'range',
    startDate: `${month}-01`,
    endDate: `${month}-01`,
    startTime: '08:00',
    endTime: '17:00',
    location: '',
    detailsHe: '',
  };
}

function EventFields({
  draft,
  onPatch,
}: {
  draft: Draft;
  onPatch: (patch: Partial<Draft>) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
        <Field label="שם האירוע">
          <input
            className={inputClass}
            value={draft.nameHe}
            onChange={(event) => onPatch({ nameHe: event.target.value })}
            placeholder="לדוגמה: מטווח חי״ר"
          />
        </Field>
        <Field label="סוג">
          <select
            className={inputClass}
            value={draft.kind}
            onChange={(event) => onPatch({ kind: event.target.value as RangeEvent['kind'] })}
          >
            <option value="range">{KIND_LABELS.range}</option>
            <option value="training">{KIND_LABELS.training}</option>
          </select>
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="מתאריך">
          <input
            type="date"
            className={inputClass}
            value={draft.startDate}
            onChange={(event) => {
              const startDate = event.target.value;
              onPatch(
                startDate && startDate > draft.endDate
                  ? { startDate, endDate: startDate }
                  : { startDate },
              );
            }}
          />
        </Field>
        <Field label="עד תאריך">
          <input
            type="date"
            className={inputClass}
            min={draft.startDate}
            value={draft.endDate}
            onChange={(event) => onPatch({ endDate: event.target.value })}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="משעה">
          <input
            type="time"
            className={inputClass}
            value={draft.startTime}
            onChange={(event) => onPatch({ startTime: event.target.value })}
          />
        </Field>
        <Field label="עד שעה">
          <input
            type="time"
            className={inputClass}
            value={draft.endTime}
            onChange={(event) => onPatch({ endTime: event.target.value })}
          />
        </Field>
      </div>

      <Field label="מיקום">
        <input
          className={inputClass}
          value={draft.location}
          onChange={(event) => onPatch({ location: event.target.value })}
          placeholder="לדוגמה: מטווח דרומי"
        />
      </Field>

      <Field label="פירוט">
        <textarea
          rows={3}
          className={inputClass}
          value={draft.detailsHe}
          onChange={(event) => onPatch({ detailsHe: event.target.value })}
          placeholder="ציוד, מי מדריך, מה להביא"
        />
      </Field>
    </div>
  );
}

/**
 * Ranges and training (מטווחים ואימונים). The admin publishes unit-wide events
 * for the selected month; every soldier sees the same list. It is information
 * only and takes no part in the scheduler.
 */
export default function RangesTab({ data, month, canEdit, onChange, notify }: Props) {
  const events = useMemo(
    () =>
      data.rangeEvents
        .filter(
          (event) =>
            event.startDate.slice(0, 7) <= month && event.endDate.slice(0, 7) >= month,
        )
        .sort(
          (a, b) =>
            a.startDate.localeCompare(b.startDate) ||
            a.startTime.localeCompare(b.startTime),
        ),
    [data.rangeEvents, month],
  );

  const [draft, setDraft] = useState<Draft>(() => emptyDraft(month));
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<RangeEvent | null>(null);

  const openCreate = () => {
    setDraft(emptyDraft(month));
    setCreating(true);
  };

  const saveNew = () => {
    const name = draft.nameHe.trim();
    if (!name) {
      notify('יש להזין שם לאירוע');
      return;
    }
    onChange((prev) => ({
      ...prev,
      rangeEvents: [...prev.rangeEvents, { ...draft, nameHe: name, id: newId('range') }],
    }));
    setCreating(false);
    notify('האירוע נוסף ליומן');
  };

  const saveEdit = () => {
    if (!editing) return;
    const name = editing.nameHe.trim();
    if (!name) {
      notify('יש להזין שם לאירוע');
      return;
    }
    onChange((prev) => ({
      ...prev,
      rangeEvents: prev.rangeEvents.map((event) =>
        event.id === editing.id ? { ...editing, nameHe: name } : event,
      ),
    }));
    setEditing(null);
    notify('האירוע עודכן');
  };

  const remove = (event: RangeEvent) => {
    if (!window.confirm(`למחוק את "${event.nameHe}"?`)) return;
    onChange((prev) => ({
      ...prev,
      rangeEvents: prev.rangeEvents.filter((item) => item.id !== event.id),
    }));
    notify('האירוע נמחק');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            מטווחים ואימונים
          </h2>
          <Badge tone="indigo">{formatHebrewMonth(month)}</Badge>
        </div>
        {canEdit && (
          <Button variant="primary" onClick={openCreate}>
            ＋ הוספת אירוע
          </Button>
        )}
      </div>

      {events.length === 0 ? (
        <Card className="text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            אין מטווחים או אימונים בחודש זה.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {events.map((event) => (
            <Card key={event.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                      {event.nameHe}
                    </h3>
                    <Badge tone={event.kind === 'range' ? 'indigo' : 'info'}>
                      {KIND_LABELS[event.kind]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {formatDateRange(event.startDate, event.endDate)}
                    <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                    <span className="tabular-nums">
                      {event.startTime}–{event.endTime}
                    </span>
                    {event.location && (
                      <>
                        <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                        {event.location}
                      </>
                    )}
                  </p>
                  {event.detailsHe && (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">
                      {event.detailsHe}
                    </p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" onClick={() => setEditing({ ...event })}>
                      עריכה
                    </Button>
                    <Button variant="ghost" onClick={() => remove(event)}>
                      מחיקה
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {creating && (
        <Modal
          title="הוספת מטווח או אימון"
          onClose={() => setCreating(false)}
          footer={
            <>
              <Button onClick={() => setCreating(false)}>ביטול</Button>
              <Button variant="primary" onClick={saveNew}>
                הוספה
              </Button>
            </>
          }
        >
          <EventFields draft={draft} onPatch={(patch) => setDraft({ ...draft, ...patch })} />
        </Modal>
      )}

      {editing && (
        <Modal
          title="עריכת אירוע"
          onClose={() => setEditing(null)}
          footer={
            <>
              <Button onClick={() => setEditing(null)}>ביטול</Button>
              <Button variant="primary" onClick={saveEdit}>
                שמירה
              </Button>
            </>
          }
        >
          <EventFields
            draft={editing}
            onPatch={(patch) => setEditing({ ...editing, ...patch })}
          />
        </Modal>
      )}
    </div>
  );
}
