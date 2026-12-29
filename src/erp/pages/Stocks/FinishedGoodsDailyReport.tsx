import { useAuth } from '@erp/context/AuthContext';
import { useSharedEntriesPending } from '@erp/context/SharedEntriesContext';
import { FinishedMovementCorrection } from './FinishedMovementCorrection';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInventory } from '@erp/context/InventoryContext';
import { TableSearch } from '@erp/components/ui/TableSearch';
import { finishedGoodLabel } from '@erp/lib/finishedGoodsData';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { movementsByProduct, stockPeriod, stockQuantity, stockReportDays } from '@erp/lib/finishedStockReport';
import { matchesTableSearch } from '@erp/lib/tableSearch';
import { DateInput } from '../../../components/DateInput';
import { reportMonthBounds, StockBalanceLine } from './StockBalanceLine';

const pageSize = 50;
const button = 'rounded border border-gray-300 px-3 py-2 text-sm font-medium disabled:opacity-50';
const cell = 'border-b border-r px-3 py-2 whitespace-nowrap';
const quantity = (value: number | null) => value === null ? 'Not recorded' : value.toLocaleString('en-IN', { maximumFractionDigits: 6 });

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value: string | number | null) {
  const text = typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : String(value ?? '');
  return '"' + text.replaceAll('"', '""') + '"';
}

export function FinishedGoodsDailyReport() {
  const [params, setParams] = useSearchParams();
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const category = params.get('category');
  const brand = params.get('brand');
  const unit = params.get('unit');
  const returnParams = new URLSearchParams(params);
  returnParams.delete('tab');
  const { finishedProducts, finishedMovements, finishedCategories, finishedLoading, finishedError, reloadFinished } = useInventory();
  const { user } = useAuth();
  const pending = useSharedEntriesPending();
  const canEdit = Boolean(user && !user.id.startsWith('demo-') && ['accounts', 'admin'].includes(user.role));
  const [format, setFormat] = useState<'csv' | 'xlsx'>('xlsx');
  const [editing, setEditing] = useState<{ id: string; item: string }>();
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [descending, setDescending] = useState(false);
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const days = useMemo(() => stockReportDays(from, to), [from, to]);
  const dateLabels = useMemo(() => days.map(formatDisplayDate), [days]);

  const indexed = useMemo(() => movementsByProduct(finishedMovements), [finishedMovements]);
  const rows = useMemo(() => {
    if (!days.length) return [];
    return finishedProducts.filter(product =>
      (!category || product.category === category) &&
      (!brand || product.brand.toLowerCase() === brand.toLowerCase()) &&
      (!unit || product.unit === unit)
    ).map(product => {
      const moves = indexed.get(product.id) ?? [];
      const totals = stockPeriod(product, moves, from, to);
      const month = reportMonthBounds(from, to);
      const monthly = stockPeriod(product, moves, month.monthStart, month.monthEnd);
      const daily = days.flatMap(day => {
        const value = totals.daily.get(day);
        return [stockQuantity(value?.IN ?? 0), stockQuantity(value?.OUT ?? 0)];
      });
      return { id: product.id, item: finishedGoodLabel(product), category: finishedCategories[product.category] ?? product.category,
        unit: product.unit, opening: totals.openingStock, closing: totals.currentStock,
        monthOpening: monthly.openingStock, monthClosing: month.monthClosed ? monthly.currentStock : null, daily };
    });
  }, [category, brand, unit, days, finishedProducts, indexed, finishedCategories, from, to]);

  const filtered = useMemo(() => rows.filter(row => !query.trim() || matchesTableSearch(query, [
    row.id, row.item, row.category, row.unit, quantity(row.opening), quantity(row.closing), row.daily, row.daily.map(quantity), days, dateLabels,
  ])).sort((a, b) => (descending ? -1 : 1) * (a.item.localeCompare(b.item) || a.id.localeCompare(b.id))), [rows, query, days, dateLabels, descending]);
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  async function exportReport(format: 'csv' | 'xlsx') {
    setError('');
    setExporting(true);
    try {
      const filename = `finished-goods-${from}-to-${to}.${format}`;
      const headings = ['Finished product', 'Opening Stock', ...dateLabels.flatMap(date => [`${date} IN`, `${date} OUT`]),
        'Closing Stock', 'Product ID', 'Category', 'Unit'];
      const values = filtered.map(row => [row.item, row.opening, ...row.daily, row.closing, row.id, row.category, row.unit]);
      if (format === 'csv') {
        const csv = [headings, ...values].map(row => row.map(csvCell).join(',')).join('\r\n');
        download(filename, new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
      } else {
        const { default: ExcelJS } = await import('exceljs');
        const book = new ExcelJS.Workbook();
        const sheet = book.addWorksheet('Daily stock', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
        sheet.addRow(headings).font = { bold: true };
        sheet.addRows(values);
        sheet.columns.forEach((column, index) => { column.width = index === 0 ? 58 : 18; });
        const data = await book.xlsx.writeBuffer();
        download(filename, new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      }
    } catch {
      setError('The download failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="min-w-0 space-y-4">
      <Link to={`/stock?${returnParams}`} className="text-sm underline">Back to Finished Goods</Link>
      <h1 className="text-2xl font-semibold text-navy">Finished Goods Stock Movements</h1>
      <form className="flex flex-wrap items-end gap-3 rounded-card border border-slate-200 bg-white p-4" onSubmit={event => {
        event.preventDefault();
        if (!stockReportDays(draftFrom, draftTo).length) return;
        const next = new URLSearchParams(params);
        next.set('from', draftFrom);
        next.set('to', draftTo);
        setParams(next);
        setPage(0);
      }}>
        <label>From<DateInput className={button} value={draftFrom} onValueChange={setDraftFrom} required /></label>
        <label>To<DateInput className={button} value={draftTo} onValueChange={setDraftTo} required /></label>
        <button className={button} disabled={!stockReportDays(draftFrom, draftTo).length}>View stock movements</button>
      </form>
      {!days.length ? <p role="alert">Choose a valid date range of up to 366 days.</p>
      : finishedLoading ? <p role="status">Loading finished-goods stock…</p>
      : finishedError ? <div role="alert">{finishedError} <button className={button} onClick={() => void reloadFinished()}>Retry</button></div>
      : <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>{formatDisplayDate(from)} to {formatDisplayDate(to)}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm">Format <select className={button} value={format}
              onChange={event => setFormat(event.target.value === 'csv' ? 'csv' : 'xlsx')}>
              <option value="xlsx">Excel (.xlsx)</option>
              <option value="csv">CSV (.csv)</option>
            </select></label>
            <button className={button} disabled={exporting || !filtered.length} onClick={() => void exportReport(format)}>
              {exporting ? 'Preparing download?' : 'Download'}
            </button>
          </div>
        </div>
        {notice && <p role="status" className="text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <TableSearch label="Search stock movements" onSearch={value => { setQuery(value); setPage(0); }} filters={
          <label className="text-sm font-medium">Category
            <select className="mt-1 block h-10 rounded-md border border-slate-300 bg-white px-3" value={category ?? ''} onChange={event => {
              const next = new URLSearchParams(params);
              if (event.target.value) next.set('category', event.target.value);
              else next.delete('category');
              setParams(next);
              setPage(0);
            }}>
              <option value="">All categories</option>
              {Object.entries(finishedCategories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        } />
        <StockBalanceLine from={from} to={to} rows={filtered} />
        <div tabIndex={0} role="region" aria-label="Scrollable daily stock table" className="max-w-full overflow-x-auto rounded border">
          <table data-custom-search className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th rowSpan={2} scope="col" aria-sort={descending ? 'descending' : 'ascending'} className={`${cell} sticky left-0 z-10 min-w-48 bg-gray-50 text-left sm:min-w-72`}>
                  <button onClick={() => { setDescending(!descending); setPage(0); }}>Finished product {descending ? '↓' : '↑'}</button>
                </th>
                <th rowSpan={2} scope="col" className={cell}>Opening Stock</th>
                {days.map((day, index) => <th key={day} scope="colgroup" colSpan={2} className={cell}>{dateLabels[index]}</th>)}
                {['Closing Stock', 'Product ID', 'Category', 'Unit'].map(label => <th key={label} rowSpan={2} scope="col" className={cell}>{label}</th>)}
              </tr>
              <tr className="bg-gray-50">{days.flatMap(day => ['IN', 'OUT'].map(type => <th key={day + type} scope="col" className={cell}>{type}</th>))}</tr>
            </thead>
            <tbody>
              {visible.map(row => <tr key={row.id}>
                <th scope="row" className={`${cell} sticky left-0 bg-white text-left whitespace-normal`}><span className="block">{row.item}</span>
                  {canEdit && <button type="button" className="mt-1 text-xs font-medium underline" disabled={pending}
                    aria-label={`Edit movements for ${row.item}`} onClick={() => { setNotice(''); setEditing(row); }}>Edit</button>}
                </th>
                {[quantity(row.opening), ...row.daily.map(quantity), quantity(row.closing), row.id, row.category, row.unit]
                  .map((value, index) => <td key={index} className={`${cell} ${index <= row.daily.length + 1 ? 'text-right tabular-nums' : ''}`}>{value}</td>)}
              </tr>)}
              {!filtered.length && <tr><td className="p-4" colSpan={6 + 2 * days.length}>No products match your search.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span aria-live="polite" className="text-sm">{filtered.length ? currentPage * pageSize + 1 : 0}–{currentPage * pageSize + visible.length} of {filtered.length} products</span>
            <button className={button} disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Previous</button>
            <button className={button} disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</button>
          </div>
        </div>
      </>}
      {editing && <FinishedMovementCorrection productId={editing.id} label={editing.item}
        movements={(indexed.get(editing.id) ?? []).filter(movement => movement.date >= from && movement.date <= to)
          .slice().sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))}
        onClose={() => setEditing(undefined)} onSaved={() => {
          setEditing(undefined);
          setNotice('Stock movement corrected.');
          void reloadFinished();
        }} />}
    </section>
  );
}
