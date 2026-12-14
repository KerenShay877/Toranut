import { useMemo, useState } from 'react';
import type { AppData, Soldier } from '../types';
import { EXEMPTION_LABELS, GUARD_DUTY_ID } from '../constants';
import { formatPoints, newId } from '../lib/utils';
import { emptyRequest } from '../lib/constraints';
import { suggestionsForPersonalNumber } from '../lib/auth';
import { isInGrace } from '../lib/slots';
import { removeSoldier, upsertSoldier } from '../lib/mutations';
import { todayKey } from '../lib/dates';
import { Badge, Button, Card, EmptyState } from './ui';
import SoldierModal from './SoldierModal';

interface Props {
  data: AppData;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
  onGoToNewSoldiers: () => void;
}

export default function SoldiersTab({
  data,
  onChange,
  notify,
  onGoToNewSoldiers,
}: Props) {
  const [editing, setEditing] = useState<Soldier | null>(null);
  const [isNew, setIsNew] = useState(false);
  const today = todayKey();

  const graceCount = data.soldiers.filter(
    (soldier) => soldier.isActive && isInGrace(soldier, today),
  ).length;

  const soldiers = useMemo(
    () =>
      data.soldiers
        .filter((soldier) => !isInGrace(soldier, today) || !soldier.isActive)
        .sort(
          (a, b) =>
            Number(b.isActive) - Number(a.isActive) ||
            a.fullName.localeCompare(b.fullName, 'he'),
        ),
    [data.soldiers, today],
  );

  const activeCount = soldiers.filter((soldier) => soldier.isActive).length;

  const openNew = () => {
    const personalNumber = suggestionsForPersonalNumber(data);
    setEditing({
      id: newId('soldier'),
      fullName: '',
      isActive: true,
      points: data.settings.pointsBaseline,
      personalNumber,
      password: personalNumber,
      exemptions: [],
      exemptionRequest: emptyRequest(),
      serviceRequest: emptyRequest(),
      serviceConditions: '',
      preferences: {},
      createdAt: new Date().toISOString(),
      graceUntil: null,
    });
    setIsNew(true);
  };

  const openEdit = (soldier: Soldier) => {
    setEditing(soldier);
    setIsNew(false);
  };

  const save = (soldier: Soldier) => {
    onChange((prev) => upsertSoldier(prev, soldier));
    setEditing(null);
    notify(isNew ? 'החייל נוסף לרשימה' : 'פרטי החייל נשמרו');
  };

  const toggleActive = (soldier: Soldier) => {
    onChange((prev) =>
      upsertSoldier(prev, { ...soldier, isActive: !soldier.isActive }),
    );
  };

  const remove = (soldier: Soldier) => {
    if (
      !window.confirm(
        `למחוק את ${soldier.fullName}? האילוצים שלו יימחקו והשיבוצים הקיימים יסומנו כחסרי שיבוץ. הדבר אינו ניתן לשחזור.`,
      )
    ) {
      return;
    }
    onChange((prev) => removeSoldier(prev, soldier.id));
    setEditing(null);
    notify('החייל נמחק');
  };

  if (soldiers.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon="👥"
          title="עוד אין חיילים ברשימה"
          description="הוסף חיילים, הגדר פטורים והעדפות, ואז אפשר לשבץ תורנויות באופן אוטומטי. חייל חדש מומלץ להוסיף בלשונית החיילים החדשים."
        >
          <Button variant="primary" onClick={onGoToNewSoldiers}>
            🌱 לחיילים החדשים
          </Button>
          <Button onClick={openNew}>＋ הוסף חייל קיים</Button>
        </EmptyState>
        {editing && (
          <SoldierModal
            data={data}
            soldier={editing}
            isNew={isNew}
            onClose={() => setEditing(null)}
            onSave={save}
            onDelete={remove}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            ניהול חיילים ופטורים
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {activeCount} חיילים פעילים
            {graceCount > 0 && `, מתוכם ${graceCount} חדשים`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onGoToNewSoldiers}>🌱 חיילים חדשים</Button>
          <Button variant="primary" onClick={openNew}>
            ＋ הוסף חייל קיים
          </Button>
        </div>
      </div>

      {graceCount > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-2 border-indigo-200 bg-indigo-50/60 py-3 dark:border-indigo-400/30 dark:bg-indigo-500/10">
          <p className="text-sm text-indigo-900 dark:text-indigo-100">
            {graceCount === 1
              ? 'חייל חדש אחד בתקופת חסד.'
              : `${graceCount} חיילים חדשים בתקופת חסד.`}{' '}
            הם בלשונית נפרדת ומשובצים רק כשאין חלופה.
          </p>
          <Button variant="ghost" onClick={onGoToNewSoldiers}>
            מעבר לחיילים החדשים ←
          </Button>
        </Card>
      )}

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-right text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-4 py-3 font-medium">שם החייל</th>
                <th className="px-4 py-3 font-medium">מספר אישי</th>
                <th className="px-4 py-3 font-medium">סטטוס</th>
                <th className="px-4 py-3 font-medium">ניקוד</th>
                <th className="px-4 py-3 font-medium">פטורים</th>
                <th className="px-4 py-3 font-medium">העדפות</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {soldiers.map((soldier) => {
                const preferenceChips = data.dutyTypes.filter(
                  (duty) => duty.id !== GUARD_DUTY_ID && soldier.preferences[duty.id],
                );
                return (
                  <tr
                    key={soldier.id}
                    className={`border-t border-slate-100 dark:border-slate-800 ${
                      soldier.isActive
                        ? ''
                        : 'bg-slate-50/70 text-slate-400 dark:bg-slate-950/40 dark:text-slate-500'
                    }`}
                  >
                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {soldier.fullName}
                        {(soldier.exemptionRequest.text.trim() !== '' ||
                          soldier.serviceRequest.text.trim() !== '' ||
                          soldier.exemptionRequest.documents.length > 0 ||
                          soldier.serviceRequest.documents.length > 0) && (
                          <span
                            title="יש בקשה מהחייל — פתחו את כרטיס החייל"
                            className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200"
                          >
                            📎 בקשה
                          </span>
                        )}
                      </span>
                    </td>
                    <td
                      dir="ltr"
                      className="px-4 py-3 text-left text-slate-600 dark:text-slate-300"
                    >
                      {soldier.personalNumber}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleActive(soldier)}
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                          soldier.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25'
                            : 'border-slate-300 bg-slate-100 text-slate-500 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                        }`}
                      >
                        {soldier.isActive ? 'פעיל' : 'בארכיון'}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-semibold text-indigo-700 dark:text-indigo-300">
                      {formatPoints(soldier.points)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {soldier.exemptions.length === 0 ? (
                          <span className="text-slate-300 dark:text-slate-600">—</span>
                        ) : (
                          soldier.exemptions.map((tag) => (
                            <Badge key={tag} tone="hard">
                              {EXEMPTION_LABELS[tag]}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {preferenceChips.length === 0 ? (
                          <span className="text-slate-300 dark:text-slate-600">—</span>
                        ) : (
                          preferenceChips.map((duty) => (
                            <Badge
                              key={duty.id}
                              tone={soldier.preferences[duty.id] === 'prefer' ? 'success' : 'soft'}
                            >
                              {soldier.preferences[duty.id] === 'prefer' ? '👍' : '👎'}{' '}
                              {duty.nameHe}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-left">
                      <Button variant="ghost" onClick={() => openEdit(soldier)}>
                        עריכה
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="text-xs text-slate-400 dark:text-slate-500">
        חייל בארכיון נשמר עם הניקוד שלו אך לא משובץ. חיילים חדשים מנוהלים בלשונית חיילים
        חדשים.
      </p>

      {editing && (
        <SoldierModal
          data={data}
          soldier={editing}
          isNew={isNew}
          onClose={() => setEditing(null)}
          onSave={save}
          onDelete={remove}
        />
      )}
    </div>
  );
}
