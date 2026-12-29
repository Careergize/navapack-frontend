import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { DateInput } from '../../../components/DateInput';
import { TableSearch } from '@erp/components/ui/TableSearch';
import { api } from '@erp/lib/api';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { stockReportDays } from '@erp/lib/finishedStockReport';
import { registerError } from '@erp/lib/registerApi';
import { matchesTableSearch } from '@erp/lib/tableSearch';
import { StockBalanceLine } from './StockBalanceLine';

type Kind = 'consumables' | 'spares';
type Item = { id: string; code: string; name: string; category: string; unit: string; opening: string | null; closing: string | null; month_opening: string | null; month_closing?: string | null };
type Total = { item_id: string; date: string; movement_type: 'IN' | 'OUT'; quantity: string };
type Report = { days: string[]; items: Item[]; totals: Total[]; month_closed: boolean };
const directions = ['IN', 'OUT'] as const;
const control = 'h-10 rounded-md border border-slate-300 bg-white px-3 text-sm';
const cell = 'whitespace-nowrap border-b border-slate-200 px-3 py-2';
const pageSize = 25;

function csvCell(value: string | number) {
  const text = typeof value === 'string' && /^[\s]*[=+@-]/.test(value) ? "'" + value : String(value);
  return '"' + text.replaceAll('"', '""') + '"';
}

export function CatalogueDailyMovements({ kind }: { kind: Kind }) {
  const title = kind === 'spares' ? 'Spares' : 'Consumables';
  const today = new Date().toLocaleDateString('en-CA');
  const [from, setFrom] = useState(today.slice(0, 8) + '01');
  const [to, setTo] = useState(today);
  const [report, setReport] = useState<Report>();
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [error, setError] = useState('');
  const days = stockReportDays(from, to);
  const categories = [...new Set(report?.items.map(item => item.category).filter(Boolean))].sort();
  const categoryLabel = (value: string) => value === 'IMPORTED' ? 'Imported' : value === 'LOCAL' ? 'Local' : value || 'Unclassified';
  const byItem = useMemo(() => {
    const map = new Map<string, Map<string, string>>();
    for (const total of report?.totals ?? []) {
      if (!map.has(total.item_id)) map.set(total.item_id, new Map());
      map.get(total.item_id)!.set(total.date + total.movement_type, total.quantity);
    }
    return map;
  }, [report]);
  const filtered = (report?.items ?? []).filter(item => (!category || item.category === category) && matchesTableSearch(query, [
    item.name, item.code, item.unit, categoryLabel(item.category), item.opening, item.closing, ...(byItem.get(item.id)?.values() ?? []),
  ]));
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const quantity = (item: Item, date: string, direction: string) => byItem.get(item.id)?.get(date + direction) ?? '0';

  async function view(event: FormEvent) {
    event.preventDefault();
    if (!days.length || loading) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<Omit<Report, 'days'>>(`/${kind}/daily-movements/`, { params: { date_from: from, date_to: to } });
      setReport({ ...data, days });
      setPage(0);
    } catch (cause) {
      setReport(undefined);
      setError(registerError(cause));
    } finally {
      setLoading(false);
    }
  }

  async function download() {
    if (!report || exporting) return;
    setExporting(true);
    setError('');
    try {
      const header = ['Item', 'Code', 'Category', 'Unit', 'Opening Stock', ...report.days.flatMap(day => directions.map(direction => `${formatDisplayDate(day)} ${direction}`)), 'Closing Stock'];
      const values = filtered.map(item => [item.name, item.code, categoryLabel(item.category), item.unit, item.opening ?? 'Unknown',
        ...report.days.flatMap(day => directions.map(direction => quantity(item, day, direction))), item.closing ?? 'Unknown']);
      let blob: Blob;
      if (format === 'csv') {
        blob = new Blob(['\uFEFF', [header, ...values].map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
      } else {
        const { default: ExcelJS } = await import('exceljs');
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Daily movements', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
        sheet.addRow(header).font = { bold: true };
        for (const row of values) sheet.addRow(row.map((value, index) => index >= 4 && value !== 'Unknown' ? Number(value) : value));
        sheet.columns.forEach((column, index) => { column.width = index === 0 ? 36 : 19; });
        blob = new Blob([new Uint8Array(await workbook.xlsx.writeBuffer())], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${kind}-daily-${report.days[0]}-to-${report.days.at(-1)}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(registerError(cause));
    } finally {
      setExporting(false);
    }
  }

  return <div className="space-y-4">
    <Link className="text-sm underline" to={`/${kind}`}>Back to {title}</Link>
    <h1 className="text-2xl font-semibold text-navy">{title} Stock Movements</h1>
    <form onSubmit={view} className="flex flex-wrap items-end gap-3 rounded-card border border-slate-200 bg-white p-4">
      <label className="text-sm">From<DateInput value={from} onValueChange={setFrom} className={`block ${control}`} required /></label>
      <label className="text-sm">To<DateInput value={to} onValueChange={setTo} className={`block ${control}`} required /></label>
      <button className="h-10 rounded-md bg-navy px-4 text-sm text-white disabled:opacity-50" disabled={loading || !days.length}>{loading ? 'Loading…' : 'View stock movements'}</button>
      {from && to && !days.length && <p role="alert" className="text-sm">Choose an inclusive range of up to 366 days.</p>}
    </form>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {report && <>
      <TableSearch label={`Search ${kind}`} onSearch={value => { setQuery(value); setPage(0); }} filters={<>
        <label className="text-sm">Category<select className={`block ${control}`} value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}>
          <option value="">All categories</option>
          {categories.map(value => <option key={value} value={value}>{categoryLabel(value)}</option>)}
        </select></label>
        <label className="text-sm">Format<select className={`block ${control}`} value={format} onChange={event => setFormat(event.target.value === 'csv' ? 'csv' : 'xlsx')}>
          <option value="xlsx">Excel</option><option value="csv">CSV</option>
        </select></label>
        <button className={control} type="button" disabled={exporting || loading || !filtered.length} onClick={() => void download()}>{exporting ? 'Preparing…' : 'Download'}</button>
      </>} />
      <StockBalanceLine from={report.days[0]} to={report.days.at(-1)!} monthClosed={report.month_closed}
        rows={filtered.map(item => ({ ...item, monthOpening: item.month_opening, monthClosing: item.month_closing }))} />
      <div tabIndex={0} role="region" aria-label={`${title} daily Stock IN and OUT`} className="overflow-x-auto rounded-card border border-slate-300 bg-white">
        <table data-custom-search className="w-full border-separate border-spacing-0 text-sm">
          <thead className="bg-slate-100">
            <tr><th rowSpan={2} scope="col" className={`sticky left-0 z-10 bg-slate-100 text-left ${cell}`}>Item</th>
              <th rowSpan={2} scope="col" className={cell}>Opening Stock</th>
              {report.days.map(day => <th key={day} colSpan={2} scope="colgroup" className={`border-l border-slate-200 ${cell}`}>{formatDisplayDate(day)}</th>)}
              <th rowSpan={2} scope="col" className={cell}>Closing Stock</th></tr>
            <tr>{report.days.flatMap(day => directions.map(direction => <th key={day + direction} scope="col" className={`text-right ${cell}`}>{direction}</th>))}</tr>
          </thead>
          <tbody>{visible.map(item => <tr key={item.id}>
            <th scope="row" className={`sticky left-0 bg-white text-left font-medium ${cell}`}>{item.name}<span className="block text-xs font-normal text-slate-600">{item.code} · {item.unit}</span></th>
            <td className={`text-right tabular-nums ${cell}`}>{item.opening ?? 'Unknown'}</td>
            {report.days.flatMap(day => directions.map(direction => <td key={day + direction} className={`text-right tabular-nums ${cell}`}>{quantity(item, day, direction)}</td>))}
            <td className={`text-right tabular-nums ${cell}`}>{item.closing ?? 'Unknown'}</td>
          </tr>)}</tbody>
        </table>
        {!visible.length && <p className="p-4 text-sm text-slate-600">No items match your search.</p>}
      </div>
      {filtered.length > pageSize && <div className="flex flex-wrap items-center gap-3 text-sm">
        <button className={control} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page + 1} of {Math.ceil(filtered.length / pageSize)}</span>
        <button className={control} disabled={(page + 1) * pageSize >= filtered.length} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </>}
  </div>;
}
