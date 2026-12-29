import { formatDisplayDate } from '@erp/lib/formatDisplayDate';

type Balance = number | string | null;
type BalanceRow = { unit: string; opening: Balance; closing: Balance; monthOpening?: Balance; monthClosing?: Balance };

export function reportMonthBounds(from: string, to: string) {
  const end = new Date(`${to.slice(0, 7)}-01T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  const monthEnd = end.toISOString().slice(0, 10);
  return { monthStart: `${from.slice(0, 7)}-01`, monthEnd, monthClosed: monthEnd < new Date().toLocaleDateString('en-CA') };
}

export function StockBalanceLine({ from, to, rows, monthClosed }: { from: string; to: string; rows: readonly BalanceRow[]; monthClosed?: boolean }) {
  const month = reportMonthBounds(from, to);
  const format = (field: 'opening' | 'closing' | 'monthOpening' | 'monthClosing') => {
    const groups = new Map<string, { total: number; unknown: boolean }>();
    for (const row of rows) {
      const group = groups.get(row.unit) ?? { total: 0, unknown: false };
      const value = row[field];
      if (value == null || !Number.isFinite(Number(value))) group.unknown = true;
      else group.total += Number(value);
      groups.set(row.unit, group);
    }
    return [...groups].map(([unit, group]) => group.unknown ? `Unknown ${unit}` :
      `${group.total.toLocaleString('en-IN', { maximumFractionDigits: 6 })} ${unit}`).join(' · ') || '—';
  };
  return <div className="flex flex-wrap justify-between gap-x-6 gap-y-2 rounded-card border border-slate-200 bg-white px-4 py-3 text-sm tabular-nums">
    <span>Opening stock · {formatDisplayDate(from)} <strong className="ml-2">{format('opening')}</strong></span>
    <span>Closing stock · {formatDisplayDate(to)} <strong className="ml-2">{format('closing')}</strong></span>
    <span>Month opening · {formatDisplayDate(month.monthStart)} <strong className="ml-2">{format('monthOpening')}</strong></span>
    <span>Month closing · {formatDisplayDate(month.monthEnd)} <strong className="ml-2">{(monthClosed ?? month.monthClosed) ? format('monthClosing') : 'Pending'}</strong></span>
  </div>;
}
