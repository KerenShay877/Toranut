import { useMemo, useState } from 'react';
import type {
  AppData,
  Assignment,
  DutyRequirement,
  DutyType,
  MonthSchedule,
  RequirementMode,
  Soldier,
} from '../types';
import { getDutyColorStyle } from '../constants';
import {
  eachDate,
  formatDateRange,
  formatHebrewDate,
  formatHebrewMonth,
  getMonthDates,
  lastDayOfMonth,
  shiftDate,
  todayKey,
  weekdayOf,
} from '../lib/dates';
import { addRequirementWithAssignments } from '../lib/mutations';
import { getReplacementCandidates } from '../lib/recommendations';
import { GRACE_ASSIGNMENT_NOTE, generateAssignments } from '../lib/scheduler';
import {
  assignmentEnd,
  assignmentLength,
  buildDutySlots,
  buildSlotsForRequirement,
  isGraceForStart,
} from '../lib/slots';
import { getMonthPoints } from '../lib/points';
import { newId } from '../lib/utils';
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
  const [cardRef, setCardRef] = useState<{ id: string; month: string } | null>(null);
  /** Phone board: the day whose duties are listed under the month grid. */
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [addingRequirement, setAddingRequirement] = useState(false);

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

  const cells = useMemo(() => {
    if (dates.length === 0) return [] as string[];
    const first = dates[0]!;
    const last = dates[dates.length - 1]!;
    const list: string[] = [];
    const leading = weekdayOf(first);
    for (let offset = leading; offset > 0; offset -= 1) {
      list.push(shiftDate(first, -offset));
    }
    list.push(...dates);
    const trailing = 6 - weekdayOf(last);
    for (let offset = 1; offset <= trailing; offset += 1) {
      list.push(shiftDate(last, offset));
    }
    return list;
  }, [dates]);

  const assignmentsByDate = useMemo(() => {
    const map = new Map<string, { assignment: Assignment; month: string }[]>();
    if (cells.length === 0) return map;
    const visibleDates = new Set(cells);
    for (const [scheduleMonth, monthSchedule] of Object.entries(data.schedules)) {
      for (const assignment of monthSchedule.assignments) {
        const end = assignmentEnd(assignment);
        for (const date of eachDate(assignment.date, end)) {
          if (!visibleDates.has(date)) continue;
          const list = map.get(date) ?? [];
          list.push({ assignment, month: scheduleMonth });
          map.set(date, list);
        }
      }
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          (dutyOrder.get(a.assignment.dutyTypeId) ?? 0) -
            (dutyOrder.get(b.assignment.dutyTypeId) ?? 0) ||
          a.assignment.date.localeCompare(b.assignment.date),
      );
    }
    return map;
  }, [data.schedules, cells, dutyOrder]);

  const assignedSlots =
    schedule?.assignments.filter((assignment) => assignment.soldierId).length ?? 0;
  const unassignedSlots =
    schedule?.assignments.filter((assignment) => !assignment.soldierId).length ?? 0;
  const graceAssignments =
    schedule?.assignments.filter(
      (assignment) => assignment.soldierId && assignment.note === GRACE_ASSIGNMENT_NOTE,
    ).length ?? 0;

  const cardSchedule = cardRef ? data.schedules[cardRef.month] : undefined;
  const cardAssignment =
    cardSchedule?.assignments.find((item) => item.id === cardRef?.id) ?? null;
  const cardMonthPoints = useMemo(
    () => getMonthPoints(cardSchedule, data),
    [cardSchedule, data],
  );

  /**
   * The phone board starts on today (or the first day of the month) and accepts
   * any date visible in the grid, including the neighbouring month's days.
   */
  const activeDate =
    pickedDate && cells.includes(pickedDate)
      ? pickedDate
      : dates.includes(today)
        ? today
        : (dates[0] ?? '');
  const activeEntries = assignmentsByDate.get(activeDate) ?? [];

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
    setCardRef(null);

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
    setCardRef(null);
    notify('השיבוץ נמחק');
  };

  const assignSoldier = (
    targetMonth: string,
    assignmentId: string,
    soldierId: string | null,
  ) => {
    const soldier = soldierId
      ? data.soldiers.find((item) => item.id === soldierId)
      : undefined;
    onChange((prev) => {
      const current = prev.schedules[targetMonth];
      if (!current) return prev;
      const target = current.assignments.find((assignment) => assignment.id === assignmentId);
      const note =
        soldier && target && isGraceForStart(soldier, target.date)
          ? GRACE_ASSIGNMENT_NOTE
          : undefined;
      return {
        ...prev,
        schedules: {
          ...prev.schedules,
          [targetMonth]: {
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
    notify(soldierId ? 'השיבוץ עודכן' : 'החייל הוסר מהמשבצת');
  };

  const updateAssignment = (
    targetMonth: string,
    assignmentId: string,
    patch: Partial<Assignment>,
  ) => {
    onChange((prev) => {
      const current = prev.schedules[targetMonth];
      if (!current) return prev;
      return {
        ...prev,
        schedules: {
          ...prev.schedules,
          [targetMonth]: {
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

  const setCallUp = (targetMonth: string, assignmentId: string, marked: boolean) => {
    if (!canEdit) return;
    onChange((prev) => {
      const current = prev.schedules[targetMonth];
      if (!current) return prev;
      return {
        ...prev,
        schedules: {
          ...prev.schedules,
          [targetMonth]: {
            ...current,
            assignments: current.assignments.map((assignment) =>
              assignment.id === assignmentId
                ? { ...assignment, wasCallUp: marked ? true : undefined }
                : assignment,
            ),
          },
        },
      };
    });
    notify(marked ? 'התורנות סומנה כהקפצה' : 'סימון ההקפצה הוסר');
  };

  const updateDutyType = (dutyTypeId: string, patch: Partial<DutyType>) => {
    onChange((prev) => ({
      ...prev,
      dutyTypes: prev.dutyTypes.map((duty) =>
        duty.id === dutyTypeId ? { ...duty, ...patch } : duty,
      ),
    }));
  };

  const openAddRequirement = () => {
    if (schedule?.committed) {
      notify('החודש כבר אושר — יש לבטל את אישור הניקוד לפני הוספת דרישה');
      return;
    }
    if (!data.dutyTypes.some((duty) => duty.isActive)) {
      notify('אין סוגי תורנות פעילים — הוסף קודם תורנות בהגדרות');
      return;
    }
    setAddingRequirement(true);
  };

  const saveNewRequirement = (requirement: DutyRequirement) => {
    const count = buildSlotsForRequirement(requirement).length;
    onChange((prev) => addRequirementWithAssignments(prev, requirement));
    setAddingRequirement(false);
    setPickedDate(requirement.startDate);
    notify(
      count === 1
        ? 'נוספה דרישת תורנות — הכרטיס ממתין לבחירת חייל'
        : `נוספה דרישת תורנות — ${count} כרטיסים ממתינים לבחירת חיילים`,
    );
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
              <Button
                onClick={openAddRequirement}
                disabled={schedule?.committed}
                title={
                  schedule?.committed
                    ? 'החודש אושר — לא ניתן להוסיף דרישות'
                    : 'הוספת דרישת תורנות ישירות ללוח השיבוצים'
                }
              >
                ＋ הוספת דרישת תורנות
              </Button>
              <Button onClick={onOpenSettings}>דרישות החודש</Button>
            </div>
          )}
        </div>
      </section>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
        {schedule && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {assignedSlots} שיבוצים בחודש
              </span>
              {unassignedSlots > 0 && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                  {unassignedSlots} ללא חייל משובץ
                </span>
              )}
            </div>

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
            {cells.map((date) => {
              const inMonth = date.startsWith(month);
              const weekend = weekdayOf(date) === 5 || weekdayOf(date) === 6;
              const isToday = date === today;
              const selected = date === activeDate;
              const dayEntries = assignmentsByDate.get(date) ?? [];
              const background = !inMonth
                ? weekend
                  ? 'bg-amber-50/40 dark:bg-amber-400/[0.03]'
                  : 'bg-slate-50/80 dark:bg-slate-950/40'
                : weekend
                  ? 'bg-amber-50/70 dark:bg-amber-400/[0.06]'
                  : 'bg-white dark:bg-slate-900';
              return (
                <div
                  key={date}
                  onClick={() => setPickedDate(date)}
                  title={inMonth ? undefined : formatHebrewDate(date)}
                  className={`flex min-h-[3.6rem] cursor-pointer flex-col items-stretch gap-1 p-1 text-center transition ${background} ${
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
                    aria-label={`${formatHebrewDate(date)} · ${dayEntries.length} תורנויות`}
                    className="mx-auto rounded-full"
                  >
                    <span
                      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none ${
                        isToday
                          ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                          : !inMonth
                            ? 'text-slate-400 dark:text-slate-500'
                            : weekend
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {Number(date.slice(-2))}
                    </span>
                  </button>
                  <div className="mt-0.5 flex flex-col items-stretch gap-1">
                    {dayEntries.map(({ assignment, month: scheduleMonth }) => {
                      const duty = dutyById.get(assignment.dutyTypeId);
                      if (!duty) return null;
                      const soldier = assignment.soldierId
                        ? soldierById.get(assignment.soldierId)
                        : undefined;
                      return (
                        <CalendarEntry
                          key={`${scheduleMonth}-${assignment.id}-${date}-grid`}
                          assignment={assignment}
                          duty={duty}
                          soldier={soldier}
                          onOpen={() => setCardRef({ id: assignment.id, month: scheduleMonth })}
                          showAdminMark={canEdit}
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
                {activeEntries.length === 0
                  ? 'אין תורנויות'
                  : `${activeEntries.length} תורנויות`}
              </span>
            </div>
            {activeEntries.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                אין תורנויות ביום זה
              </p>
            ) : (
              <div className="space-y-1.5">
                {activeEntries.map(({ assignment, month: scheduleMonth }) => {
                  const duty = dutyById.get(assignment.dutyTypeId);
                  if (!duty) return null;
                  const soldier = assignment.soldierId
                    ? soldierById.get(assignment.soldierId)
                    : undefined;
                  return (
                    <CalendarEntry
                      key={`${scheduleMonth}-${assignment.id}-${activeDate}-mobile`}
                      assignment={assignment}
                      duty={duty}
                      soldier={soldier}
                      onOpen={() => setCardRef({ id: assignment.id, month: scheduleMonth })}
                      showAdminMark={canEdit}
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
            {cells.map((date) => {
              const inMonth = date.startsWith(month);
              const weekend = weekdayOf(date) === 5 || weekdayOf(date) === 6;
              const isToday = date === today;
              const dayEntries = assignmentsByDate.get(date) ?? [];
              const background = !inMonth
                ? weekend
                  ? 'bg-amber-50/40 dark:bg-amber-400/[0.03]'
                  : 'bg-slate-50/80 dark:bg-slate-950/40'
                : weekend
                  ? 'bg-amber-50/60 dark:bg-amber-400/[0.05]'
                  : 'bg-white dark:bg-slate-900';

              return (
                <div
                  key={date}
                  title={inMonth ? undefined : formatHebrewDate(date)}
                  className={`min-h-[9rem] p-1.5 ${background}`}
                >
                  <div className="mb-1 flex items-center gap-1">
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[13px] font-bold ${
                        isToday
                          ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                          : !inMonth
                            ? 'text-slate-400 dark:text-slate-500'
                            : weekend
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {Number(date.slice(-2))}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {dayEntries.map(({ assignment, month: scheduleMonth }) => {
                      const duty = dutyById.get(assignment.dutyTypeId);
                      if (!duty) return null;
                      const soldier = assignment.soldierId
                        ? soldierById.get(assignment.soldierId)
                        : undefined;
                      return (
                        <CalendarEntry
                          key={`${scheduleMonth}-${assignment.id}-${date}`}
                          assignment={assignment}
                          duty={duty}
                          soldier={soldier}
                          onOpen={() => setCardRef({ id: assignment.id, month: scheduleMonth })}
                          showAdminMark={canEdit}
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
          {dutyTypes.map((duty) => {
            const colorStyle = getDutyColorStyle(duty.color);
            return (
              <span key={duty.id} className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${colorStyle.dot}`}
                  style={colorStyle.vars}
                />
                {duty.nameHe}
              </span>
            );
          })}
        </div>
      </div>

      {cardAssignment && cardSchedule && cardRef && (
        <DutyCardModal
          data={data}
          assignment={cardAssignment}
          schedule={cardSchedule}
          monthPoints={cardMonthPoints}
          canEdit={canEdit}
          onAssign={(assignmentId, soldierId) =>
            assignSoldier(cardRef.month, assignmentId, soldierId)
          }
          onUpdate={(assignmentId, patch) =>
            updateAssignment(cardRef.month, assignmentId, patch)
          }
          onUpdateDuty={updateDutyType}
          onSetCallUp={(assignmentId, marked) =>
            setCallUp(cardRef.month, assignmentId, marked)
          }
          onClose={() => setCardRef(null)}
        />
      )}

      {addingRequirement && (
        <AddRequirementModal
          data={data}
          month={month}
          defaultDate={activeDate}
          onSave={saveNewRequirement}
          onClose={() => setAddingRequirement(false)}
        />
      )}
    </div>
  );
}

function AddRequirementModal({
  data,
  month,
  defaultDate,
  onSave,
  onClose,
}: {
  data: AppData;
  month: string;
  defaultDate: string;
  onSave: (requirement: DutyRequirement) => void;
  onClose: () => void;
}) {
  const activeDuties = data.dutyTypes.filter((duty) => duty.isActive);
  const firstDuty = activeDuties[0];
  const firstDate = `${month}-01`;
  const lastDate = lastDayOfMonth(month);
  const initialDate = defaultDate.startsWith(month) ? defaultDate : firstDate;

  const [dutyTypeId, setDutyTypeId] = useState(firstDuty?.id ?? '');
  const [mode, setMode] = useState<RequirementMode>('daily');
  const [startDate, setStartDate] = useState(initialDate);
  const [endDate, setEndDate] = useState(initialDate);
  const [startTime, setStartTime] = useState(firstDuty?.defaultStartTime ?? '08:00');
  const [endTime, setEndTime] = useState(firstDuty?.defaultEndTime ?? '17:00');
  const [quota, setQuota] = useState('1');
  const [error, setError] = useState<string | null>(null);

  const parsedQuota = (() => {
    const value = Number(quota);
    return Number.isFinite(value) ? Math.max(1, Math.min(20, Math.floor(value))) : 1;
  })();

  const validRange = Boolean(startDate && endDate && endDate >= startDate);
  const previewCount = !validRange
    ? 0
    : mode === 'block'
      ? parsedQuota
      : eachDate(startDate, endDate).length * parsedQuota;

  const submit = () => {
    if (!dutyTypeId) {
      setError('יש לבחור סוג תורנות');
      return;
    }
    if (!startDate || !endDate) {
      setError('יש לבחור תאריך התחלה ותאריך סיום');
      return;
    }
    if (!startDate.startsWith(month) || !endDate.startsWith(month)) {
      setError('התאריכים חייבים להיות בחודש הנבחר');
      return;
    }
    if (endDate < startDate) {
      setError('תאריך הסיום חייב להיות אחרי תאריך ההתחלה');
      return;
    }
    if (!startTime || !endTime) {
      setError('יש להזין שעת התחלה ושעת סיום');
      return;
    }
    onSave({
      id: newId('requirement'),
      month,
      dutyTypeId,
      mode,
      startDate,
      endDate,
      startTime,
      endTime,
      quota: parsedQuota,
    });
  };

  if (!firstDuty) {
    return (
      <Modal title="הוספת דרישת תורנות" onClose={onClose} footer={<Button onClick={onClose}>סגירה</Button>}>
        <p className="py-6 text-center text-sm text-slate-400 dark:text-slate-500">
          אין סוגי תורנות פעילים במערכת.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      title="הוספת דרישת תורנות"
      subtitle={formatHebrewMonth(month)}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>ביטול</Button>
          <Button variant="primary" onClick={submit}>
            הוספה ללוח
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200">
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              סוג התורנות
            </span>
            <select
              className={inputClass}
              value={dutyTypeId}
              onChange={(event) => {
                const nextId = event.target.value;
                const nextDuty = activeDuties.find((duty) => duty.id === nextId);
                setDutyTypeId(nextId);
                if (nextDuty) {
                  setStartTime(nextDuty.defaultStartTime);
                  setEndTime(nextDuty.defaultEndTime);
                }
              }}
            >
              {activeDuties.map((duty) => (
                <option key={duty.id} value={duty.id}>
                  {duty.nameHe}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              סוג המשבצת
            </span>
            <select
              className={inputClass}
              value={mode}
              onChange={(event) => setMode(event.target.value as RequirementMode)}
            >
              <option value="daily">כל יום — כרטיס לכל תאריך</option>
              <option value="block">בלוק אחד — כרטיס לכל הטווח</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              תאריך התחלה
            </span>
            <input
              type="date"
              className={inputClass}
              value={startDate}
              min={firstDate}
              max={lastDate}
              onChange={(event) => {
                const next = event.target.value;
                setStartDate(next);
                if (!endDate || endDate < next) setEndDate(next);
              }}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              תאריך סיום
            </span>
            <input
              type="date"
              className={inputClass}
              value={endDate}
              min={startDate || firstDate}
              max={lastDate}
              onChange={(event) => setEndDate(event.target.value)}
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
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                עד שעה
              </span>
              <input
                type="time"
                className={inputClass}
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              חיילים נדרשים
            </span>
            <input
              type="number"
              min={1}
              max={20}
              className={inputClass}
              value={quota}
              onChange={(event) => setQuota(event.target.value)}
            />
          </label>
        </div>

        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
          {mode === 'block'
            ? 'בלוק אחד — חייל אחד לכל הטווח (למשל ליווי קבלנים או הגנ״ש).'
            : 'כל יום — כרטיס נפרד לכל תאריך בטווח.'}{' '}
          {previewCount > 0 &&
            (previewCount === 1
              ? 'ייווצר כרטיס אחד ללא חייל משובץ, שאפשר לשבץ ידנית מהלוח.'
              : `ייווצרו ${previewCount} כרטיסים ללא חייל משובץ, שאפשר לשבץ ידנית מהלוח.`)}
        </p>
      </div>
    </Modal>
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
  showAdminMark,
}: {
  assignment: Assignment;
  duty: DutyType;
  soldier: Soldier | undefined;
  onOpen: () => void;
  compact?: boolean;
  /** Admin-only call-up marker; never shown to soldiers or guests. */
  showAdminMark: boolean;
}) {
  const colors = getDutyColorStyle(duty.color);
  const end = assignmentEnd(assignment);
  const length = assignmentLength(assignment);
  const grace = Boolean(soldier && isGraceForStart(soldier, assignment.date));
  const hours = assignmentHours(assignment, duty);
  const callUpMark = showAdminMark && assignment.wasCallUp === true;
  const soldierLabel = soldier
    ? `${soldier.fullName}${grace ? ' 🌱' : ''}`
    : 'אין חייל משובץ';

  /** Every role gets a clickable card with the full details. */
  const shell = (content: React.ReactNode, className: string, title: string) => (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      title={title}
      style={colors.vars}
      className={`${className} cursor-pointer transition hover:shadow-md`}
    >
      {content}
    </button>
  );

  if (compact) {
    return shell(
      <>
        <span className="line-clamp-2 text-[10px] font-bold leading-[12px]">
          {callUpMark ? '🚨 ' : ''}
          {duty.nameHe}
        </span>
        <span
          className={`mt-0.5 line-clamp-2 text-[9px] font-semibold leading-[11px] ${
            soldier ? '' : 'italic opacity-75'
          }`}
        >
          {soldierLabel}
        </span>
      </>,
      `block w-full rounded-md border px-1 py-0.5 text-right shadow-sm ${colors.chip} ${
        soldier ? '' : 'border-dashed'
      }`,
      `${duty.nameHe} · ${formatDateRange(assignment.date, end)} · ${hours} · ${
        soldier?.fullName ?? 'אין חייל משובץ'
      }${grace ? ' · חייל חדש' : ''}${callUpMark ? ' · בהקפצה' : ''}`,
    );
  }

  return shell(
    <>
      <span className="flex items-center justify-between gap-1">
        <span className="flex min-w-0 items-center gap-1">
          {callUpMark && <span title="בהקפצה">🚨</span>}
          <span className="truncate text-sm font-bold leading-5">{duty.nameHe}</span>
        </span>
        {length > 1 && (
          <span className="shrink-0 rounded bg-white/60 px-1 text-[10px] font-semibold leading-4 dark:bg-black/25">
            {length} ימים
          </span>
        )}
      </span>
      <span
        className={`mt-0.5 block truncate text-[13px] font-semibold leading-5 ${
          soldier ? '' : 'italic opacity-75'
        }`}
      >
        {soldierLabel}
      </span>
      <span className="flex items-center gap-1 text-[12px] leading-5 opacity-80">
        <span aria-hidden="true">🕒</span>
        <span dir="ltr" className="inline-block">
          {hours}
        </span>
      </span>
    </>,
    `block w-full rounded-md border px-2 py-1.5 text-right shadow-sm ${colors.chip} ${
      soldier ? '' : 'border-dashed'
    }`,
    `${duty.nameHe} · ${formatDateRange(assignment.date, end)} · ${hours} · ${
      soldier?.fullName ?? 'אין חייל משובץ'
    }${grace ? ' · חייל חדש' : ''}${callUpMark ? ' · בהקפצה' : ''}`,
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
  onSetCallUp,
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
  onSetCallUp: (assignmentId: string, marked: boolean) => void;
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
  const colors = getDutyColorStyle(duty ? duty.color : 'slate');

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
            {soldier && (
              <Button variant="danger" onClick={() => onAssign(assignment.id, null)}>
                הסר חייל מהמשבצת
              </Button>
            )}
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
                    title="המלצת מחליף מהירה לפי כל הכללים"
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
                    {topPick.tier === 1
                      ? 'חייל חדש בתקופת חסד'
                      : 'עומד בכל התנאים'}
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
                      {candidate.soldier.fullName}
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
            מסודרים לפי התאמה: קודם מי שעומד בכל התנאים. אזהרה לא מונעת שיבוץ.
          </p>
          <div className="space-y-1.5">
            {filtered.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-400 dark:text-slate-500">
                לא נמצאו חיילים
              </p>
            )}
            {filtered.map(({ soldier: item, warnings, tier }) => {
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
          <div className={`rounded-xl border p-4 ${colors.soft}`} style={colors.vars}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium opacity-75">חייל משובץ</p>
                <p className={`text-xl font-bold ${soldier ? '' : 'italic opacity-75'}`}>
                  {soldier ? soldier.fullName : 'אין חייל משובץ'}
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
          </dl>

          {canEdit && (
            <label
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                assignment.wasCallUp
                  ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/10 dark:text-amber-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <span>
                <span className="block text-sm font-semibold">
                  🚨 התורנות הייתה בהקפצה
                </span>
                <span className="block text-xs opacity-75">
                  סימון פנימי שמוצג למנהל בלבד ואינו משפיע על השיבוץ או על הניקוד.
                </span>
              </span>
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-amber-600"
                checked={assignment.wasCallUp === true}
                onChange={(event) => onSetCallUp(assignment.id, event.target.checked)}
              />
            </label>
          )}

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
