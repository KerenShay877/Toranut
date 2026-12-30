import { useMemo, useState } from 'react';
import type { AppData, Assignment, DutyType, MonthSchedule, Soldier } from '../types';
import { DUTY_COLORS } from '../constants';
import {
  eachDate,
  formatDateRange,
  formatHebrewDate,
  formatHebrewMonth,
  getMonthDates,
  todayKey,
  weekdayOf,
} from '../lib/dates';
import { getReplacementCandidates } from '../lib/recommendations';
import { GRACE_ASSIGNMENT_NOTE, generateAssignments } from '../lib/scheduler';
import {
  assignmentEnd,
  assignmentLength,
  buildDutySlots,
  isGraceForStart,
} from '../lib/slots';
import { formatPoints } from '../lib/utils';
import { getAssignmentPoints, getMonthPoints } from '../lib/points';
import { Badge, Button, Modal, inputClass } from './ui';

const WEEKDAY_LABELS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const WEEKDAY_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];

interface Props {
  data: AppData;
  month: string;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
  /** Admin can generate, edit, swap and clear. Everyone else only reads the board. */
  canEdit: boolean;
  onOpenSettings: () => void;
}

export default function ScheduleTab({
  data,
  month,
  onChange,
  notify,
  canEdit,
  onOpenSettings,
}: Props) {
  const [cardId, setCardId] = useState<string | null>(null);
  /** Phone board: the day whose duties are listed under the month grid. */
  const [pickedDate, setPickedDate] = useState<string | null>(null);

  const schedule = data.schedules[month] as MonthSchedule | undefined;
  const dates = useMemo(() => getMonthDates(month), [month]);
  const today = todayKey();

  const plannedSlots = useMemo(() => buildDutySlots(data, month).length, [data, month]);

  const dutyTypes = data.dutyTypes.filter(
    (duty) =>
      duty.isActive ||
      schedule?.assignments.some((assignment) => assignment.dutyTypeId === duty.id),
  );
  const dutyOrder = useMemo(
    () => new Map(data.dutyTypes.map((duty, index) => [duty.id, index])),
    [data.dutyTypes],
  );
  const dutyById = useMemo(
    () => new Map(data.dutyTypes.map((duty) => [duty.id, duty])),
    [data.dutyTypes],
  );
  const soldierById = useMemo(
    () => new Map(data.soldiers.map((soldier) => [soldier.id, soldier])),
    [data.soldiers],
  );
  const activeSoldiers = data.soldiers.filter((soldier) => soldier.isActive);

  const assignmentsByDate = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    if (!schedule) return map;
    for (const assignment of schedule.assignments) {
      // Only staffed duties are drawn on the board.
      if (!assignment.soldierId) continue;
      const end = assignmentEnd(assignment);
      for (const date of eachDate(assignment.date, end)) {
        if (!date.startsWith(month)) continue;
        const list = map.get(date) ?? [];
        list.push(assignment);
        map.set(date, list);
      }
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          (dutyOrder.get(a.dutyTypeId) ?? 0) - (dutyOrder.get(b.dutyTypeId) ?? 0) ||
          a.date.localeCompare(b.date),
      );
    }
    return map;
  }, [schedule, month, dutyOrder]);

  const monthPoints = useMemo(() => getMonthPoints(schedule, data), [schedule, data]);

  const assignedSlots =
    schedule?.assignments.filter((assignment) => assignment.soldierId).length ?? 0;
  const graceAssignments =
    schedule?.assignments.filter(
      (assignment) => assignment.soldierId && assignment.note === GRACE_ASSIGNMENT_NOTE,
    ).length ?? 0;

  const cells = useMemo(() => {
    if (dates.length === 0) return [] as (string | null)[];
    const list: (string | null)[] = Array.from({ length: weekdayOf(dates[0]!) }, () => null);
    list.push(...dates);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [dates]);

  const cardAssignment = schedule?.assignments.find((item) => item.id === cardId) ?? null;

  /**
   * The phone board starts on today (or the first day of the month) and follows
   * the month picker: a date from another month is simply ignored.
   */
  const activeDate =
    pickedDate && pickedDate.startsWith(month)
      ? pickedDate
      : dates.includes(today)
        ? today
        : (dates[0] ?? '');
  const activeAssignments = assignmentsByDate.get(activeDate) ?? [];

  const generate = () => {
    if (activeSoldiers.length === 0) {
      notify('אין חיילים פעילים — יש להוסיף חיילים לפני שיבוץ');
      return;
    }
    if (plannedSlots === 0) {
      notify('אין דרישות תורנות לחודש זה — הוסף אותן ב״דרישות החודש״');
      return;
    }
    if (schedule?.committed) {
      notify('החודש כבר אושר — יש לבטל את אישור הניקוד לפני שיבוץ מחדש');
      return;
    }
    if (
      schedule &&
      schedule.assignments.length > 0 &&
      !window.confirm('קיים שיבוץ לחודש זה. שיבוץ מחדש יחליף את השיבוץ הנוכחי. להמשיך?')
    ) {
      return;
    }

    const assignments = generateAssignments(data, month);
    const now = new Date().toISOString();
    onChange((prev) => ({
      ...prev,
      schedules: {
        ...prev.schedules,
        [month]: {
          month,
          assignments,
          generatedAt: now,
          placementApproved: false,
          committed: false,
          committedAt: null,
          committedPoints: {},
        },
      },
    }));
    setCardId(null);

    const unassigned = assignments.filter((assignment) => !assignment.soldierId).length;
    const graceUsed = assignments.filter(
      (assignment) => assignment.soldierId && assignment.note === GRACE_ASSIGNMENT_NOTE,
    ).length;
    const parts = [
      unassigned > 0
        ? `השיבוץ נוצר — ${unassigned} משבצות לא אוישו`
        : 'השיבוץ נוצר בהצלחה',
    ];
    if (graceUsed > 0) parts.push(`${graceUsed} שיבוצים לחיילים חדשים`);
    notify(parts.join(' · '));
  };

  const clearSchedule = () => {
    if (!schedule) return;
    if (schedule.committed) {
      notify('יש לבטל את אישור הניקוד לפני מחיקת השיבוץ');
      return;
    }
    if (!window.confirm('למחוק את השיבוץ של חודש זה?')) return;
    onChange((prev) => {
      const schedules = { ...prev.schedules };
      delete schedules[month];
      return { ...prev, schedules };
    });
    setCardId(null);
    notify('השיבוץ נמחק');
  };

  const assignSoldier = (assignmentId: string, soldierId: string | null) => {
    if (!schedule) return;
    const soldier = soldierId
      ? data.soldiers.find((item) => item.id === soldierId)
      : undefined;
    onChange((prev) => {
      const current = prev.schedules[month];
      if (!current) return prev;
      const target = current.assignments.find((assignment) => assignment.id === assignmentId);
      const note =
        soldier && target && isGraceForStart(soldier, target.date)
          ? GRACE_ASSIGNMENT_NOTE
          : soldierId
            ? undefined
            : 'שיבוץ ידני ללא חייל';
      return {
        ...prev,
        schedules: {
          ...prev.schedules,
          [month]: {
            ...current,
            assignments: current.assignments.map((assignment) =>
              assignment.id === assignmentId
                ? {
                    ...assignment,
                    soldierId,
                    isManualOverride: true,
                    note,
                  }
                : assignment,
            ),
          },
        },
      };
    });
    notify(soldierId ? 'השיבוץ עודכן ידנית' : 'המשבצת סומנה כחסרת שיבוץ');
  };

  const updateAssignment = (assignmentId: string, patch: Partial<Assignment>) => {
    if (!schedule) return;
    onChange((prev) => {
      const current = prev.schedules[month];
      if (!current) return prev;
      return {
        ...prev,
        schedules: {
          ...prev.schedules,
          [month]: {
            ...current,
            assignments: current.assignments.map((assignment) =>
              assignment.id === assignmentId
                ? { ...assignment, ...patch, isManualOverride: true }
                : assignment,
            ),
          },
        },
      };
    });
    notify('כרטיס התורנות עודכן');
  };

  const updateDutyType = (dutyTypeId: string, patch: Partial<DutyType>) => {
    onChange((prev) => ({
      ...prev,
      dutyTypes: prev.dutyTypes.map((duty) =>
        duty.id === dutyTypeId ? { ...duty, ...patch } : duty,
      ),
    }));
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="hidden text-xs font-semibold text-indigo-600 dark:text-indigo-300 sm:block">
              לוח שיבוצים
            </p>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white sm:mt-0.5 sm:text-2xl">
              {formatHebrewMonth(month)}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {schedule?.committed ? (
                <Badge tone="success">החודש אושר</Badge>
              ) : (
                schedule?.placementApproved && <Badge tone="success">השיבוץ אושר</Badge>
              )}
              {graceAssignments > 0 && (
                <Badge tone="indigo">{graceAssignments} שיבוצים לחיילים חדשים</Badge>
              )}
            </div>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                onClick={generate}
                className="px-4 py-2 text-[15px] font-semibold"
              >
                שבץ אוטומטית
              </Button>
              <Button onClick={onOpenSettings}>דרישות החודש</Button>
            </div>
          )}
        </div>
      </section>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
        {schedule && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {assignedSlots} שיבוצים בחודש
            </span>

            {canEdit && !schedule.committed && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="ghost" onClick={clearSchedule} className="text-xs sm:text-sm">
                  מחיקת השיבוץ
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Phone board: one square month grid, then the duties of the chosen day. */}
        <div className="lg:hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40">
            {WEEKDAY_LETTERS.map((letter, index) => (
              <div
                key={letter}
                className={`py-1.5 text-center text-[11px] font-bold ${
                  index >= 5
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {letter}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px bg-slate-200 dark:bg-slate-800">
            {cells.map((date, index) => {
              if (!date) {
                return (
                  <div
                    key={`blank-${index}`}
                    className="min-h-[3.6rem] bg-slate-50/70 dark:bg-slate-950/40"
                  />
                );
              }
              const weekend = weekdayOf(date) === 5 || weekdayOf(date) === 6;
              const isToday = date === today;
              const selected = date === activeDate;
              const dayAssignments = assignmentsByDate.get(date) ?? [];
              return (
                <div
                  key={date}
                  onClick={() => setPickedDate(date)}
                  className={`flex min-h-[3.6rem] cursor-pointer flex-col items-stretch gap-1 p-1 text-center transition ${
                    weekend
                      ? 'bg-amber-50/70 dark:bg-amber-400/[0.06]'
                      : 'bg-white dark:bg-slate-900'
                  } ${
                    selected
                      ? 'ring-2 ring-inset ring-indigo-500 dark:ring-indigo-400'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setPickedDate(date);
                    }}
                    aria-pressed={selected}
                    aria-label={`${formatHebrewDate(date)} · ${dayAssignments.length} תורנויות`}
                    className="mx-auto rounded-full"
                  >
                    <span
                      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none ${
                        isToday
                          ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                          : weekend
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {Number(date.slice(-2))}
                    </span>
                  </button>
                  <div className="mt-0.5 flex flex-col items-stretch gap-1">
                    {dayAssignments.map((assignment) => {
                      const duty = dutyById.get(assignment.dutyTypeId);
                      if (!duty) return null;
                      const soldier = assignment.soldierId
                        ? soldierById.get(assignment.soldierId)
                        : undefined;
                      return (
                        <CalendarEntry
                          key={`${assignment.id}-${date}-grid`}
                          assignment={assignment}
                          duty={duty}
                          soldier={soldier}
                          onOpen={() => setCardId(assignment.id)}
                          compact
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-200 bg-slate-50/60 px-3 py-3 dark:border-slate-800 dark:bg-slate-900/40">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {activeDate ? formatHebrewDate(activeDate) : ''}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {activeAssignments.length === 0
                  ? 'אין תורנויות'
                  : `${activeAssignments.length} תורנויות`}
              </span>
            </div>
            {activeAssignments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                אין תורנויות ביום זה
              </p>
            ) : (
              <div className="space-y-1.5">
                {activeAssignments.map((assignment) => {
                  const duty = dutyById.get(assignment.dutyTypeId);
                  if (!duty) return null;
                  const soldier = assignment.soldierId
                    ? soldierById.get(assignment.soldierId)
                    : undefined;
                  return (
                    <CalendarEntry
                      key={`${assignment.id}-${activeDate}-mobile`}
                      assignment={assignment}
                      duty={duty}
                      soldier={soldier}
                      onOpen={() => setCardId(assignment.id)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="hidden lg:block">
          <div className="grid grid-cols-7 gap-px border-b border-slate-200 bg-slate-200 text-center dark:border-slate-800 dark:bg-slate-800">
            {WEEKDAY_LABELS.map((label, index) => (
              <div
                key={label}
                className={`bg-slate-50/80 py-2 text-[13px] font-semibold dark:bg-slate-800/40 ${
                  index >= 5
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px bg-slate-200 dark:bg-slate-800">
            {cells.map((date, index) => {
              if (!date) {
                return (
                  <div
                    key={`blank-${index}`}
                    className="min-h-[9rem] bg-slate-50/70 dark:bg-slate-950/40"
                  />
                );
              }

              const weekend = weekdayOf(date) === 5 || weekdayOf(date) === 6;
              const isToday = date === today;
              const dayAssignments = assignmentsByDate.get(date) ?? [];

              return (
                <div
                  key={date}
                  className={`min-h-[9rem] p-1.5 ${
                    weekend
                      ? 'bg-amber-50/60 dark:bg-amber-400/[0.05]'
                      : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="mb-1 flex items-center gap-1">
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[13px] font-bold ${
                        isToday
                          ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                          : weekend
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {Number(date.slice(-2))}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {dayAssignments.map((assignment) => {
                      const duty = dutyById.get(assignment.dutyTypeId);
                      if (!duty) return null;
                      const soldier = assignment.soldierId
                        ? soldierById.get(assignment.soldierId)
                        : undefined;
                      return (
                        <CalendarEntry
                          key={`${assignment.id}-${date}`}
                          assignment={assignment}
                          duty={duty}
                          soldier={soldier}
                          onOpen={() => setCardId(assignment.id)}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-200 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="font-semibold text-slate-600 dark:text-slate-300">מקרא</span>
          {dutyTypes.map((duty) => (
            <span key={duty.id} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${DUTY_COLORS[duty.color].dot}`} />
              {duty.nameHe}
            </span>
          ))}
        </div>
      </div>

      {cardAssignment && schedule && (
        <DutyCardModal
          data={data}
          assignment={cardAssignment}
          schedule={schedule}
          monthPoints={monthPoints}
          canEdit={canEdit}
          onAssign={assignSoldier}
          onUpdate={updateAssignment}
          onUpdateDuty={updateDutyType}
          onClose={() => setCardId(null)}
        />
      )}
    </div>
  );
}

function assignmentHours(assignment: Assignment, duty: DutyType): string {
  return `${assignment.startTime ?? duty.defaultStartTime}–${
    assignment.endTime ?? duty.defaultEndTime
  }`;
}

function CalendarEntry({
  assignment,
  duty,
  soldier,
  onOpen,
  compact = false,
}: {
  assignment: Assignment;
  duty: DutyType;
  soldier: Soldier | undefined;
  onOpen: () => void;
  compact?: boolean;
}) {
  const colors = DUTY_COLORS[duty.color];
  const end = assignmentEnd(assignment);
  const length = assignmentLength(assignment);
  const grace = Boolean(soldier && isGraceForStart(soldier, assignment.date));
  const hours = assignmentHours(assignment, duty);

  /** Every role gets a clickable card with the full details. */
  const shell = (content: React.ReactNode, className: string, title: string) => (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      title={title}
      className={`${className} cursor-pointer transition hover:shadow-md`}
    >
      {content}
    </button>
  );

  if (compact) {
    return shell(
      <>
        <span className="line-clamp-2 text-[10px] font-bold leading-[12px]">
          {duty.nameHe}
        </span>
        <span className="mt-0.5 line-clamp-2 text-[9px] font-semibold leading-[11px]">
          {soldier ? `${soldier.fullName}${grace ? ' 🌱' : ''}` : ''}
          {assignment.isManualOverride && <span className="opacity-70"> ✎</span>}
        </span>
      </>,
      `block w-full rounded-md border px-1 py-0.5 text-right shadow-sm ${colors.chip}`,
      `${duty.nameHe} · ${formatDateRange(assignment.date, end)} · ${hours} · ${
        soldier?.fullName ?? ''
      }${grace ? ' · חייל חדש' : ''}`,
    );
  }

  return shell(
    <>
      <span className="flex items-center justify-between gap-1">
        <span className="truncate text-sm font-bold leading-5">{duty.nameHe}</span>
        {length > 1 && (
          <span className="shrink-0 rounded bg-white/60 px-1 text-[10px] font-semibold leading-4 dark:bg-black/25">
            {length} ימים
          </span>
        )}
      </span>
      <span className="mt-0.5 block truncate text-[13px] font-semibold leading-5">
        {soldier ? `${soldier.fullName}${grace ? ' 🌱' : ''}` : ''}
        {assignment.isManualOverride && <span className="opacity-70"> ✎</span>}
      </span>
      <span className="flex items-center gap-1 text-[12px] leading-5 opacity-80">
        <span aria-hidden="true">🕒</span>
        <span dir="ltr" className="inline-block">
          {hours}
        </span>
      </span>
    </>,
    `block w-full rounded-md border px-2 py-1.5 text-right shadow-sm ${colors.chip}`,
    `${duty.nameHe} · ${formatDateRange(assignment.date, end)} · ${hours} · ${
      soldier?.fullName ?? ''
    }${grace ? ' · חייל חדש' : ''}`,
  );
}

interface Draft {
  dutyTypeId: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  note: string;
  detailsHe: string;
}

function DutyCardModal({
  data,
  assignment,
  schedule,
  monthPoints,
  canEdit,
  onAssign,
  onUpdate,
  onUpdateDuty,
  onClose,
}: {
  data: AppData;
  assignment: Assignment;
  schedule: MonthSchedule;
  monthPoints: Map<string, number>;
  canEdit: boolean;
  onAssign: (assignmentId: string, soldierId: string | null) => void;
  onUpdate: (assignmentId: string, patch: Partial<Assignment>) => void;
  onUpdateDuty: (dutyTypeId: string, patch: Partial<DutyType>) => void;
  onClose: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const duty = data.dutyTypes.find((item) => item.id === assignment.dutyTypeId);
  const soldier = assignment.soldierId
    ? data.soldiers.find((item) => item.id === assignment.soldierId)
    : undefined;
  const end = assignmentEnd(assignment);
  const length = assignmentLength(assignment);
  const hours = duty ? assignmentHours(assignment, duty) : '';
  const colors = duty ? DUTY_COLORS[duty.color] : DUTY_COLORS.slate;

  const candidates = useMemo(() => {
    if (!duty) return [];
    return getReplacementCandidates({
      data,
      duty,
      assignment,
      schedule,
      monthPoints,
    });
  }, [data, monthPoints, assignment, schedule, duty]);

  const filtered = candidates.filter((item) =>
    item.soldier.fullName.includes(query.trim()),
  );
  const recommended = candidates.filter(
    (item) => item.soldier.id !== assignment.soldierId && item.tier <= 1,
  );
  const quickPicks = recommended.slice(0, 3);
  const topPick = quickPicks[0];

  if (!duty) {
    return (
      <Modal title="כרטיס תורנות" onClose={onClose}>
        <p className="py-6 text-center text-sm text-slate-400 dark:text-slate-500">
          סוג התורנות של משבצת זו אינו קיים עוד.
        </p>
      </Modal>
    );
  }

  const statusLabel = assignment.isManualOverride ? 'שיבוץ ידני' : 'שיבוץ אוטומטי';
  const grace = soldier && isGraceForStart(soldier, assignment.date);

  const beginEdit = () => {
    setEditError(null);
    setPicking(false);
    setDraft({
      dutyTypeId: assignment.dutyTypeId,
      date: assignment.date,
      endDate: assignment.endDate ?? '',
      startTime: assignment.startTime ?? duty.defaultStartTime,
      endTime: assignment.endTime ?? duty.defaultEndTime,
      note: assignment.note ?? '',
      detailsHe: duty.detailsHe,
    });
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setDraft(null);
    setEditError(null);
  };

  const saveEdit = () => {
    if (!draft) return;
    if (!draft.date) {
      setEditError('יש לבחור תאריך התחלה');
      return;
    }
    if (draft.endDate && draft.endDate < draft.date) {
      setEditError('תאריך הסיום חייב להיות אחרי תאריך ההתחלה');
      return;
    }
    if (!draft.startTime || !draft.endTime) {
      setEditError('יש להזין שעת התחלה ושעת סיום');
      return;
    }
    onUpdate(assignment.id, {
      dutyTypeId: draft.dutyTypeId,
      date: draft.date,
      endDate: draft.endDate && draft.endDate > draft.date ? draft.endDate : undefined,
      startTime: draft.startTime,
      endTime: draft.endTime,
      note: draft.note.trim() || undefined,
    });
    const targetDuty = data.dutyTypes.find((item) => item.id === draft.dutyTypeId);
    if (targetDuty && draft.detailsHe !== targetDuty.detailsHe) {
      onUpdateDuty(draft.dutyTypeId, { detailsHe: draft.detailsHe });
    }
    setEditing(false);
    setDraft(null);
  };

  return (
    <Modal
      title={duty.nameHe}
      subtitle={
        <span dir="ltr" className="inline-block">
          {formatDateRange(assignment.date, end)}
        </span>
      }
      onClose={onClose}
      wide
      footer={
        editing ? (
          <>
            <Button onClick={cancelEdit}>ביטול</Button>
            <Button variant="primary" onClick={saveEdit}>
              שמירת שינויים
            </Button>
          </>
        ) : picking ? (
          <>
            <Button variant="danger" onClick={() => onAssign(assignment.id, null)}>
              הסר שיבוץ מהמשבצת
            </Button>
            <Button onClick={() => setPicking(false)}>חזרה לפרטי התורנות</Button>
          </>
        ) : (
          <>
            {canEdit && !schedule.committed && (
              <>
                {soldier && (
                  <Button
                    variant="success"
                    onClick={() => {
                      setQuery('');
                      setPicking(true);
                    }}
                    title="המלצת מחליף מהירה לפי כל הכללים והניקוד"
                  >
                    ⚡ בלת״ם — המלצת מחליף
                  </Button>
                )}
                <Button
                  variant="primary"
                  onClick={() => {
                    setQuery('');
                    setPicking(true);
                  }}
                >
                  {soldier ? '🔄 החלפת חייל' : '＋ שיבוץ חייל'}
                </Button>
                <Button onClick={beginEdit}>✎ עריכת הכרטיס</Button>
              </>
            )}
            <Button onClick={onClose}>סגירה</Button>
          </>
        )
      }
    >
      {editing && draft ? (
        <div className="space-y-4">
          {editError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200">
              {editError}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                סוג התורנות
              </span>
              <select
                className={inputClass}
                value={draft.dutyTypeId}
                onChange={(event) => {
                  const nextId = event.target.value;
                  const nextDuty = data.dutyTypes.find((item) => item.id === nextId);
                  setDraft({
                    ...draft,
                    dutyTypeId: nextId,
                    detailsHe: nextDuty?.detailsHe ?? draft.detailsHe,
                  });
                }}
              >
                {data.dutyTypes
                  .filter((item) => item.isActive || item.id === draft.dutyTypeId)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nameHe}
                    </option>
                  ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                תאריך התחלה
              </span>
              <input
                type="date"
                className={inputClass}
                value={draft.date}
                onChange={(event) => setDraft({ ...draft, date: event.target.value })}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                תאריך סיום (לתורנות בלוק)
              </span>
              <input
                type="date"
                className={inputClass}
                value={draft.endDate}
                min={draft.date}
                onChange={(event) => setDraft({ ...draft, endDate: event.target.value })}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  משעה
                </span>
                <input
                  type="time"
                  className={inputClass}
                  value={draft.startTime}
                  onChange={(event) => setDraft({ ...draft, startTime: event.target.value })}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  עד שעה
                </span>
                <input
                  type="time"
                  className={inputClass}
                  value={draft.endTime}
                  onChange={(event) => setDraft({ ...draft, endTime: event.target.value })}
                />
              </label>
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              הערה לכרטיס
            </span>
            <input
              className={inputClass}
              value={draft.note}
              placeholder="לדוגמה: הוחלף ידנית לבקשת החייל"
              onChange={(event) => setDraft({ ...draft, note: event.target.value })}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              פרטי התורנות
            </span>
            <textarea
              rows={4}
              className={`${inputClass} resize-y`}
              value={draft.detailsHe}
              onChange={(event) => setDraft({ ...draft, detailsHe: event.target.value })}
            />
            <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
              השינויים בפרטים חלים על כל כרטיסי התורנות הזו.
            </span>
          </label>

          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-400">
            שינוי תאריך או שעות מסמן את הכרטיס כשיבוץ ידני.
          </p>
        </div>
      ) : picking ? (
        <div>
          {query.trim() === '' && topPick && (
            <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-400/30 dark:bg-emerald-500/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    ⚡ המלצה להחלפה מהירה (בלת״ם)
                  </p>
                  <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                    {topPick.soldier.fullName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    ניקוד:{' '}
                    <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                      {formatPoints(topPick.totalPoints)}
                    </span>
                    {topPick.tier === 1
                      ? ' · חייל חדש בתקופת חסד'
                      : ' · עומד בכל התנאים'}
                  </p>
                </div>
                <Button
                  variant="success"
                  onClick={() => {
                    onAssign(assignment.id, topPick.soldier.id);
                    setPicking(false);
                  }}
                >
                  החלף עכשיו
                </Button>
              </div>
              {quickPicks.length > 1 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-emerald-200 pt-2 dark:border-emerald-400/20">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    חלופות מומלצות:
                  </span>
                  {quickPicks.slice(1).map((candidate) => (
                    <button
                      key={candidate.soldier.id}
                      type="button"
                      onClick={() => {
                        onAssign(assignment.id, candidate.soldier.id);
                        setPicking(false);
                      }}
                      className="rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
                    >
                      {candidate.soldier.fullName} ({formatPoints(candidate.totalPoints)})
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {query.trim() === '' && !topPick && (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100">
              אין חייל פנוי שעומד בכל התנאים לתורנות זו. אפשר לשבץ ידנית מהרשימה
              למטה (עם אזהרה).
            </div>
          )}
          <input
            className={inputClass}
            placeholder="חיפוש חייל לפי שם..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoFocus
          />
          <p className="mt-1 mb-3 text-xs text-slate-500 dark:text-slate-400">
            מסודרים לפי התאמה וניקוד: קודם מי שעומד בכל התנאים. אזהרה לא מונעת שיבוץ.
          </p>
          <div className="space-y-1.5">
            {filtered.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-400 dark:text-slate-500">
                לא נמצאו חיילים
              </p>
            )}
            {filtered.map(({ soldier: item, totalPoints, warnings, tier }) => {
              const isCurrent = item.id === assignment.soldierId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onAssign(assignment.id, item.id);
                    setPicking(false);
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-right transition ${
                    isCurrent
                      ? 'border-indigo-300 bg-indigo-50 dark:border-indigo-400/40 dark:bg-indigo-500/15'
                      : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {item.fullName}
                      {isCurrent && (
                        <span className="ms-2 text-xs font-normal text-indigo-600 dark:text-indigo-300">
                          (משובץ כעת)
                        </span>
                      )}
                      {!isCurrent && tier < 2 && (
                        <span className="ms-2 align-middle">
                          <Badge tone={tier === 0 ? 'success' : 'indigo'}>
                            {tier === 0 ? '⭐ מומלץ' : '🌱 חייל חדש'}
                          </Badge>
                        </span>
                      )}
                      {!item.isActive && (
                        <span className="ms-2 text-xs font-normal text-slate-400 dark:text-slate-500">
                          (לא פעיל)
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      ניקוד:{' '}
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {formatPoints(totalPoints)}
                      </span>
                    </span>
                  </span>
                  {warnings.length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {warnings.map((warning) => (
                        <Badge
                          key={warning.code}
                          tone={
                            warning.severity === 'hard'
                              ? 'hard'
                              : warning.severity === 'soft'
                                ? 'soft'
                                : 'info'
                          }
                        >
                          ⚠️ {warning.labelHe}
                        </Badge>
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`rounded-xl border p-4 ${colors.soft}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium opacity-75">חייל משובץ</p>
                <p className="text-xl font-bold">
                  {soldier ? soldier.fullName : 'טרם שובץ'}
                  {grace && <span className="ms-1">🌱</span>}
                </p>
              </div>
              <div className="text-left">
                <p className="text-xs font-medium opacity-75">שעות</p>
                <p className="text-lg font-bold">
                  <span dir="ltr" className="inline-block">
                    {hours}
                  </span>
                </p>
              </div>
            </div>
          </div>

          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
              <dt className="text-xs text-slate-500 dark:text-slate-400">תאריכים</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">
                <span dir="ltr" className="inline-block">
                  {formatDateRange(assignment.date, end)}
                </span>
                {length > 1 ? ` · ${length} ימים` : ''}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
              <dt className="text-xs text-slate-500 dark:text-slate-400">סוג משבצת</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">
                {length > 1 ? 'בלוק רצוף' : 'תורנות יומית'}
              </dd>
            </div>
            {canEdit && (
              <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                <dt className="text-xs text-slate-500 dark:text-slate-400">ניקוד לתורנות</dt>
                <dd className="font-medium text-slate-800 dark:text-slate-100">
                  {formatPoints(getAssignmentPoints(assignment, duty))}
                  {getAssignmentPoints(assignment, duty) !== duty.pointWeight && (
                    <span className="ms-1 text-xs font-normal text-amber-700 dark:text-amber-300">
                      ×1.5 סופש
                    </span>
                  )}
                </dd>
              </div>
            )}
            <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
              <dt className="text-xs text-slate-500 dark:text-slate-400">סטטוס</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">
                {statusLabel}
              </dd>
            </div>
          </dl>

          <div>
            <h4 className="mb-1 text-sm font-bold text-slate-800 dark:text-slate-100">
              פרטי התורנות
            </h4>
            <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm leading-6 text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-200">
              {duty.detailsHe.trim() || 'לא הוזנו פרטי תורנות עדיין.'}
            </div>
            {canEdit && !schedule.committed && (
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                אפשר לערוך את הכרטיס ישירות בכפתור עריכת הכרטיס.
              </p>
            )}
          </div>

          {assignment.note && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100">
              {assignment.note}
            </p>
          )}

          {schedule.committed && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              החודש אושר — לא ניתן להחליף חייל.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
