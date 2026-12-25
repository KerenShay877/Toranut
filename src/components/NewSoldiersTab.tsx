import { useMemo, useState } from 'react';
import type { AppData, Soldier } from '../types';
import { EXEMPTION_LABELS, defaultGraceUntil } from '../constants';
import { daysBetween, formatHebrewDate, todayKey } from '../lib/dates';
import { isInGrace } from '../lib/slots';
import { newId } from '../lib/utils';
import { emptyRequest } from '../lib/constraints';
import { suggestionsForPersonalNumber } from '../lib/auth';
import { removeSoldier, setSoldierGrace, upsertSoldier } from '../lib/mutations';
import { Badge, Button, Card, EmptyState } from './ui';
import SoldierModal from './SoldierModal';

interface Props {
  data: AppData;
  onChange: (updater: (prev: AppData) => AppData) => void;
  notify: (message: string) => void;
}

export default function NewSoldiersTab({ data, onChange, notify }: Props) {
  const [editing, setEditing] = useState<Soldier | null>(null);
  const [isNew, setIsNew] = useState(false);
  const today = todayKey();

  const newSoldiers = useMemo(
    () =>
      data.soldiers
        .filter((soldier) => soldier.isActive && isInGrace(soldier, today))
        .sort((a, b) => (a.graceUntil ?? '').localeCompare(b.graceUntil ?? '')),
    [data.soldiers, today],
  );

  const openNew = () => {
    const personalNumber = suggestionsForPersonalNumber(data);
    setEditing({
      id: newId('soldier'),
      fullName: '',
      isActive: true,
      points: data.settings.pointsBaseline,
      personalNumber,
      password: personalNumber,
      hasValidRange: false,
      exemptions: [],
      exemptionRequest: emptyRequest(),
      serviceRequest: emptyRequest(),
      serviceConditions: '',
      preferences: {},
      createdAt: new Date().toISOString(),
      graceUntil: defaultGraceUntil(),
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
    notify(
      soldier.graceUntil
        ? `${soldier.fullName} נוסף לרשימת החיילים החדשים`
        : `${soldier.fullName} נשמר ויעבור לרשימת החיילים`,
    );
  };

  const endGrace = (soldier: Soldier) => {
    onChange((prev) => setSoldierGrace(prev, soldier.id, null));
    notify(`${soldier.fullName} עבר לרשימת החיילים וזמין לשיבוץ רגיל`);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            חיילים חדשים בתקופת חסד
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {newSoldiers.length === 1
              ? 'חייל חדש אחד'
              : `${newSoldiers.length} חיילים חדשים`}
          </p>
        </div>
        <Button variant="primary" onClick={openNew}>
          ＋ הוסף חייל חדש
        </Button>
      </div>

      <Card className="border-indigo-200 bg-indigo-50/60 dark:border-indigo-400/30 dark:bg-indigo-500/10">
        <p className="text-sm text-indigo-900 dark:text-indigo-100">
          חייל חדש משובץ רק כשאין חייל אחר זמין. בסוף תקופת החסד הוא עובר אוטומטית
          לרשימת החיילים.
        </p>
      </Card>

      {newSoldiers.length === 0 ? (
        <EmptyState
          icon="🌱"
          title="אין חיילים בתקופת חסד"
          description="כאשר חייל חדש מצטרף, הוסף אותו כאן עם תאריך סוף תקופת החסד. הוא יופיע ברשימה עד שיסתיים החודש הראשון."
        >
          <Button variant="primary" onClick={openNew}>
            ＋ הוסף חייל חדש
          </Button>
        </EmptyState>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-right text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-4 py-3 font-medium">שם החייל</th>
                  <th className="px-4 py-3 font-medium">סוף תקופת חסד</th>
                  <th className="px-4 py-3 font-medium">נותר</th>
                  <th className="px-4 py-3 font-medium">ניקוד</th>
                  <th className="px-4 py-3 font-medium">מטווח בתוקף</th>
                  <th className="px-4 py-3 font-medium">פטורים</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {newSoldiers.map((soldier) => {
                  const daysLeft = Math.max(0, daysBetween(today, soldier.graceUntil!));
                  return (
                    <tr
                      key={soldier.id}
                      className="border-t border-slate-100 dark:border-slate-800"
                    >
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                        {soldier.fullName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {formatHebrewDate(soldier.graceUntil!)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={daysLeft <= 3 ? 'soft' : 'indigo'}>
                          {daysLeft === 0 ? 'היום האחרון' : `${daysLeft} ימים`}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-semibold text-indigo-700 dark:text-indigo-300">
                        {soldier.points}
                      </td>
                      <td className="px-4 py-3">
                        {soldier.hasValidRange ? (
                          <Badge tone="success">🎯 בתוקף</Badge>
                        ) : (
                          <Badge tone="hard">אין</Badge>
                        )}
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
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button variant="ghost" onClick={() => openEdit(soldier)}>
                            עריכה
                          </Button>
                          <Button variant="success" onClick={() => endGrace(soldier)}>
                            סיים חסד
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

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
