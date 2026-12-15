import { useMemo } from 'react';
import type { AppData } from '../types';
import { getAllTimeDutyCounts } from '../lib/points';
import { formatPoints } from '../lib/utils';
import { Card } from './ui';

interface Props { data: AppData; soldierId: string | null; }

export default function SoldierPointsTab({ data, soldierId }: Props) {
  const counts = useMemo(() => getAllTimeDutyCounts(data), [data]);
  const rows = data.soldiers.filter((s) => s.isActive).map((soldier) => ({ soldier, duties: counts.get(soldier.id) ?? 0 }))
    .sort((a, b) => b.soldier.points - a.soldier.points || a.soldier.fullName.localeCompare(b.soldier.fullName, 'he'));
  return <div className="space-y-5"><div><h2 className="text-xl font-bold">טבלת ניקוד</h2><p className="text-sm text-slate-500">הניקוד המצטבר שאושר עד היום לכל חייל.</p></div>
    <Card className="border-indigo-200 bg-indigo-50/50"><p className="text-xs text-indigo-700">הניקוד המצטבר של כלל החיילים</p><p className="mt-1 text-2xl font-extrabold text-indigo-900">{formatPoints(rows.reduce((sum, row) => sum + row.soldier.points, 0))}</p></Card>
    <Card className="overflow-hidden p-0"><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-slate-50 text-right text-xs text-slate-500"><th className="px-4 py-3">חייל</th><th className="px-4 py-3">תורנויות</th><th className="px-4 py-3">ניקוד מצטבר</th></tr></thead><tbody>{rows.map(({ soldier, duties }) => <tr key={soldier.id} className="border-t border-slate-100"><td className="px-4 py-3 font-medium">{soldier.fullName}{soldier.id === soldierId && <span className="ms-2 text-xs text-indigo-600">(אני)</span>}</td><td className="px-4 py-3 text-slate-500">{duties}</td><td className="px-4 py-3 font-bold text-emerald-700">{formatPoints(soldier.points)}</td></tr>)}</tbody></table></div></Card>
  </div>;
}
