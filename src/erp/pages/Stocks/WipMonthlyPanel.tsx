import { useEffect, useState } from 'react';
import axios from 'axios';
import type { Worksheet } from 'exceljs';
import { Plus, Trash2 } from 'lucide-react';
import './WipMonthlyPanel.css';
import { api } from '@erp/lib/api';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { today } from '@erp/lib/salesOrders';
import { blankDetail, blankRates, calculateCost, defaultCosting, type CostField, type WipDraft, type WipGroup, type WipSnapshot } from './wipMonthly';
import { readWipSheet, sheetInfo } from './wipWorkbookImport';

const groups: WipGroup[] = ['Virgin', 'Reprocessed'];
const costFields: [CostField, string][] = [
  ['sellingPrice', 'Selling price'], ['vatPercent', 'VAT %'], ['ledPercent', 'LED %'],
  ['marginPercent', 'Margin %'], ['lessBMOH', 'Less B/M OH'], ['printing', 'Printing'], ['extruder', 'Extruder'],
];
const format = (value: string | number) => Number(value).toLocaleString('en-IN', { maximumFractionDigits: 6 });
const empty = (group: WipGroup, date: string): WipDraft => ({
  group, asOf: date, unit: 'kg', version: 0, details: [blankDetail()], rates: blankRates(group),
});

export function WipMonthlyPanel({ writable }: { writable: boolean }) {
  const [snapshots, setSnapshots] = useState<WipSnapshot[]>([]);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [group, setGroup] = useState<WipGroup>('Virgin');
  const [draft, setDraft] = useState<WipDraft | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [sheets, setSheets] = useState<Worksheet[]>([]);
  const [sheetName, setSheetName] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [categoryName, setCategoryName] = useState('');
  const [showCosting, setShowCosting] = useState(false);
  const [costingAvailable, setCostingAvailable] = useState(false);
  const [deletionAvailable, setDeletionAvailable] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const [deleted, setDeleted] = useState<WipSnapshot[]>([]);
  const [managedCategory, setManagedCategory] = useState('');
  const [replacementName, setReplacementName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const current = snapshots.find(s => s.month === month && s.group === group);
  const months = [...new Set(snapshots.map(s => s.month))].sort().reverse();
  const fail = (cause: unknown) => setError(axios.isAxiosError(cause)
    ? String(cause.response?.data?.detail ?? (cause.response ? JSON.stringify(cause.response.data) : 'Cannot reach the WIP service.'))
    : cause instanceof Error ? cause.message : 'Unable to load monthly WIP.');
  const load = async () => {
    const { data } = await api.get<WipSnapshot[]>('/work-in-progress/monthly/');
    setSnapshots(data);
    return data;
  };
  useEffect(() => {
    setBusy(true);
    void load().then(data => { if (data.length) setMonth(data[0].month); }).catch(fail).finally(() => setBusy(false));
    void api.get<{ costing: boolean; deletion?: boolean }>('/work-in-progress/monthly/capabilities/')
      .then(({ data }) => { setCostingAvailable(data.costing === true); setDeletionAvailable(data.deletion === true); })
      .catch(() => { setCostingAvailable(false); setDeletionAvailable(false); });
  }, []);
  function edit(target: WipGroup, append = false) {
    const saved = snapshots.find(s => s.month === month && s.group === target);
    if (append && saved && saved.details.length >= 1000) {
      setError('This month already has the maximum of 1,000 detail rows.');
      return;
    }
    setError(''); setNotice(''); setCategoryName('');
    setManagedCategory(''); setReplacementName('');
    setShowCosting(!!saved && Object.keys(saved.costing ?? {}).length > 0);
    setGroup(target);
    setEditingId(saved?.id ?? null);
    setAdding(append);
    const next = saved ? structuredClone(saved) : empty(target, `${month}-01`);
    if (append && saved) next.details.push(blankDetail());
    setDraft(next);
  }
  async function openWorkbook(file: File) {
    setError(''); setNotice(''); setSheets([]); setSheetName(''); setWarnings([]);
    if (file.size > 5 * 1024 * 1024) { setError('Select an XLSX file under 5 MB.'); return; }
    setBusy(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const found = workbook.worksheets.filter(sheet => sheetInfo(sheet));
      if (!found.length) throw new Error('No dated Virgin or RP sheets were found.');
      setSheets(found); setSheetName(found[0].name);
    } catch (cause) { fail(cause); } finally { setBusy(false); }
  }
  function reviewWorkbookSheet() {
    setError(''); setNotice(''); setWarnings([]);
    try {
      const sheet = sheets.find(row => row.name === sheetName);
      if (!sheet) return;
      const { warnings: checks, ...imported } = readWipSheet(sheet);
      const existing = snapshots.find(row => row.month === imported.asOf.slice(0, 7) && row.group === imported.group);
      const retainedCosting = existing?.costing
        ? Object.fromEntries(Object.entries(existing.costing).filter(([category]) => category in imported.rates))
        : undefined;
      setWarnings(checks);
      setEditingId(existing?.id ?? null);
      setAdding(!existing);
      setDraft({ ...imported, version: existing?.version ?? 0, costing: retainedCosting });
      setMonth(imported.asOf.slice(0, 7)); setGroup(imported.group);
      setShowCosting(!!retainedCosting && Object.keys(retainedCosting).length > 0);
      setNotice(existing
        ? 'Review the imported data before replacing this month and group. Matching category costing was retained.'
        : 'Review quantities and COP rates before saving this imported snapshot.');
    } catch (cause) { fail(cause); }
  }
  async function download() {
    setBusy(true); setError('');
    try {
      const { downloadWipMonth } = await import('./exportWipMonthly');
      await downloadWipMonth(month, snapshots);
    } catch (cause) { fail(cause); } finally { setBusy(false); }
  }
  function addCategory() {
    if (!draft) return;
    const name = categoryName.trim();
    if (!name || name.length > 100 || Object.keys(draft.rates).some(k => k.toLowerCase() === name.toLowerCase())) {
      setError('Enter a unique category name of up to 100 characters.');
      return;
    }
    if (Object.keys(draft.rates).length >= 100) { setError('A snapshot can have up to 100 categories.'); return; }
    setDraft({ ...draft, rates: { ...draft.rates, [name]: null },
      costing: showCosting ? { ...draft.costing, [name]: defaultCosting(draft.group) } : draft.costing });
    setCategoryName(''); setError('');
  }
  function toggleCosting() {
    if (!draft) return;
    if (!showCosting) {
      const costing = { ...draft.costing };
      for (const key of Object.keys(draft.rates)) costing[key] ??= defaultCosting(draft.group);
      setDraft({ ...draft, costing });
    }
    setShowCosting(!showCosting);
  }
  function updateCost(category: string, field: CostField, value: string) {
    if (!draft) return;
    setDraft({ ...draft, costing: { ...draft.costing,
      [category]: { ...draft.costing?.[category], [field]: value || null } } });
  }
  function renameCategory() {
    if (!draft || !managedCategory) return;
    const name = replacementName.trim();
    if (!name || name.length > 100 || Object.keys(draft.rates).some(k => k !== managedCategory && k.toLowerCase() === name.toLowerCase())) {
      setError('Enter a unique category name of up to 100 characters.'); return;
    }
    const rename = <T,>(values: Record<string, T>) => Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key === managedCategory ? name : key, value]));
    setDraft({ ...draft, rates: rename(draft.rates),
      costing: draft.costing ? rename(draft.costing) : undefined,
      details: draft.details.map(row => ({ ...row, quantities: rename(row.quantities) })) });
    setManagedCategory(name); setReplacementName(''); setError('');
  }
  function removeCategory() {
    if (!draft || !managedCategory || Object.keys(draft.rates).length <= 1) return;
    if (!window.confirm(`Remove ${managedCategory} and all its quantities, COP and costing fields from this entry?`)) return;
    const omit = <T,>(values: Record<string, T>) => Object.fromEntries(Object.entries(values).filter(([key]) => key !== managedCategory));
    setDraft({ ...draft, rates: omit(draft.rates), costing: draft.costing ? omit(draft.costing) : undefined,
      details: draft.details.map(row => ({ ...row, quantities: omit(row.quantities) })) });
    setManagedCategory(''); setReplacementName(''); setError('');
  }
  function removeDetail(index: number) {
    if (!draft) return;
    if (!window.confirm('Remove this size/customer row and its quantities? Changes take effect when you save.')) return;
    const details = draft.details.filter((_, i) => i !== index);
    setDraft({ ...draft, details: details.length ? details : [blankDetail()] });
  }
  async function loadDeleted() {
    const { data } = await api.get<WipSnapshot[]>('/work-in-progress/monthly/', { params: { deleted: 'true' } });
    setDeleted(data);
  }
  async function deleteEntry(row: WipSnapshot) {
    if (!window.confirm(`Delete ${row.group === 'Reprocessed' ? 'RP' : row.group} WIP for ${row.month}? You can restore it from Deleted entries.`)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.delete(`/work-in-progress/monthly/${row.id}/`, { params: { version: row.version } });
      await load(); if (showDeleted) await loadDeleted();
      setNotice('WIP entry deleted.');
    } catch (cause) { fail(cause); } finally { setBusy(false); }
  }
  async function restoreEntry(row: WipSnapshot) {
    setBusy(true); setError(''); setNotice('');
    try {
      await api.post(`/work-in-progress/monthly/${row.id}/restore/`, { version: row.version });
      await load(); await loadDeleted(); setMonth(row.month); setGroup(row.group);
      setNotice('WIP entry restored.');
    } catch (cause) { fail(cause); } finally { setBusy(false); }
  }
  async function save() {
    if (!draft) return;
    if (Object.keys(draft.costing ?? {}).length && !costingAvailable) {
      setError('The updated costing service is required to save these fields.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      if (editingId === null) await api.post('/work-in-progress/monthly/', draft);
      else await api.put(`/work-in-progress/monthly/${editingId}/`, draft);
      setMonth(draft.asOf.slice(0, 7)); setGroup(draft.group);
      await load(); setDraft(null); setEditingId(null);
      setNotice('Monthly WIP snapshot saved.');
    } catch (cause) { fail(cause); } finally { setBusy(false); }
  }
  const categories = draft ? Object.keys(draft.rates) : [];
  const preview = draft ? categories.map(category => {
    const quantity = draft.details.reduce((n, row) => n + Number(row.quantities[category] || 0), 0);
    const rate = draft.rates[category];
    return { category, quantity, rate, total: rate === null || rate === '' ? (quantity ? null : 0) : quantity * Number(rate) };
  }) : [];
  const updateDetail = (index: number, field: 'size' | 'customer', value: string) => {
    if (draft) setDraft({ ...draft, details: draft.details.map((r, i) => i === index ? { ...r, [field]: value } : r) });
  };
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Monthly WIP valuation</h2>
    <p className="text-sm text-gray-600">Each month has separate Virgin and RP snapshots. Category quantity is the sum of its detail rows. Total COP is quantity × COP per unit.</p>
    {(error || notice) && <p role={error ? 'alert' : 'status'} className={error ? 'text-red-700' : 'text-green-800'}>{error || notice}</p>}
    {!draft && <>
      <div className="flex flex-wrap items-end gap-3">
        <label>Month<input type="month" className={ENTRY_INPUT} value={month} onChange={e => setMonth(e.target.value)} list="wip-months" /></label>
        <datalist id="wip-months">{months.map(m => <option key={m} value={m} />)}</datalist>
        {groups.map(g => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}
          className={`rounded border px-4 py-2 ${group === g ? 'bg-navy text-white' : ''}`}>{g === 'Reprocessed' ? 'RP' : g}</button>)}
        {writable && groups.map(g => <button key={g} type="button" disabled={busy || !month} onClick={() => edit(g, true)}
          className="rounded border px-4 py-2">Add {g === 'Reprocessed' ? 'RP' : g}</button>)}
        {writable && current && <button type="button" disabled={busy} onClick={() => edit(group)}
          className="rounded border px-4 py-2">Edit {group === 'Reprocessed' ? 'RP' : group}</button>}
        {writable && deletionAvailable && current && <button type="button" disabled={busy} onClick={() => void deleteEntry(current)}
          className="rounded border border-red-600 px-4 py-2 text-red-700">Delete {group === 'Reprocessed' ? 'RP' : group}</button>}
        <button type="button" disabled={busy} onClick={() => { setBusy(true); void load().catch(fail).finally(() => setBusy(false)); }} className="rounded border px-4 py-2">Refresh</button>
        <button type="button" disabled={busy || !snapshots.some(s => s.month === month)} onClick={() => void download()}
          className="rounded border px-4 py-2">Download month as Excel</button>
      </div>
      {writable && <details className="rounded border bg-white p-3">
        <summary className="cursor-pointer font-medium">Import a WIP workbook</summary>
        <p className="my-2 text-sm text-gray-600">Choose a dated Virgin or RP sheet, review its quantities and COP rates, then save it to its month. Import does not change inventory or create a transferable live WIP batch.</p>
        <input type="file" accept=".xlsx" disabled={busy} onChange={event => {
          const file = event.target.files?.[0];
          if (file) void openWorkbook(file);
        }} />
        {sheets.length > 0 && <div className="mt-3 flex flex-wrap gap-3">
          <select aria-label="Workbook sheet" className={ENTRY_INPUT} value={sheetName} onChange={event => setSheetName(event.target.value)}>
            {sheets.map(sheet => <option key={sheet.name}>{sheet.name}</option>)}
          </select>
          <button type="button" disabled={busy} onClick={reviewWorkbookSheet} className="rounded border px-3 py-2">Review sheet</button>
        </div>}
      </details>}
      {writable && deletionAvailable && <>
        <button type="button" disabled={busy} className="underline" onClick={() => {
          if (showDeleted) { setShowDeleted(false); return; }
          setBusy(true); setError('');
          void loadDeleted().then(() => setShowDeleted(true)).catch(fail).finally(() => setBusy(false));
        }}>{showDeleted ? 'Hide deleted entries' : 'Deleted entries'}</button>
        {showDeleted && <div className="rounded border bg-white p-3">
          <h3 className="font-semibold">Deleted WIP entries</h3>
          {!deleted.length && <p>No deleted entries.</p>}
          {deleted.map(row => <div key={row.id} className="flex items-center gap-3 border-t p-2">
            <span>{row.month} · {row.group === 'Reprocessed' ? 'RP' : row.group}</span>
            <button type="button" disabled={busy} className="underline" onClick={() => void restoreEntry(row)}>Restore</button>
          </div>)}
        </div>}
      </>}
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.map(g => {
          const saved = snapshots.find(s => s.month === month && s.group === g);
          return <button key={g} type="button" onClick={() => setGroup(g)} className="rounded border bg-white p-3 text-left">
            <strong>{g === 'Reprocessed' ? 'RP' : g} total</strong>
            <span className="block text-sm">{saved ? `${format(saved.totalQuantity)} ${saved.unit} · COP value ${format(saved.totalValue)}` : 'No entry'}</span>
          </button>;
        })}
      </div>
      {(() => {
        const saved = snapshots.filter(s => s.month === month);
        return saved.length === 2 && saved[0].unit === saved[1].unit
          ? <p className="font-semibold">Combined total · {format(saved.reduce((n, s) => n + Number(s.totalQuantity), 0))} {saved[0].unit} · COP value {format(saved.reduce((n, s) => n + Number(s.totalValue), 0))}</p>
          : null;
      })()}
      {current ? <>
        <p className="text-sm">As of {current.asOf} · {current.unit}</p>
        <div className="overflow-x-auto rounded border bg-white"><table className="w-full text-left text-sm">
          <thead><tr>{['Category', 'Quantity', 'COP / unit', 'Total COP'].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead>
          <tbody>{current.summary.map(r => <tr key={r.category} className="border-t">
            <td className="p-3">{r.category}</td><td className="p-3">{format(r.quantity)}</td>
            <td className="p-3">{r.cop === null ? '—' : format(r.cop)}</td><td className="p-3">{r.total === null ? '—' : format(r.total)}</td>
          </tr>)}</tbody>
          <tfoot><tr className="border-t font-semibold"><td className="p-3">Total</td><td className="p-3">{format(current.totalQuantity)}</td><td /><td className="p-3">{format(current.totalValue)}</td></tr></tfoot>
        </table></div>
        <details><summary className="cursor-pointer font-medium">Size and customer details</summary>
          <div className="overflow-x-auto"><table className="mt-2 text-left text-sm"><thead><tr>
            {['Size', 'Customer', ...Object.keys(current.rates)].map(h => <th key={h} className="whitespace-nowrap p-2">{h}</th>)}
          </tr></thead><tbody>{current.details.map((r, i) => <tr key={i} className="border-t">
            <td className="p-2">{r.size || '—'}</td><td className="p-2">{r.customer || '—'}</td>
            {Object.keys(current.rates).map(c => <td key={c} className="p-2">{r.quantities[c] ? format(r.quantities[c]) : '—'}</td>)}
          </tr>)}</tbody></table></div>
        </details>
        {!!current.costSummary?.length && <details><summary className="cursor-pointer font-medium">Costing breakdown</summary>
          <div className="overflow-x-auto"><table className="mt-2 text-left text-sm"><thead><tr>
            {['Category', 'After VAT', 'After LED', 'Margin price', 'COP-WIP', 'Total WIP'].map(h => <th key={h} className="p-2">{h}</th>)}
          </tr></thead><tbody>{current.costSummary.map(r => <tr key={r.category} className="border-t">
            {[r.category, r.afterVat, r.afterLed, r.marginPrice, r.copWip, r.total].map((v, i) =>
              <td key={i} className="p-2">{i ? format(v) : v}</td>)}
          </tr>)}</tbody></table></div>
        </details>}
      </> : <p>No {group === 'Reprocessed' ? 'RP' : group} WIP saved for this month.</p>}
    </>}
    {draft && <form className="space-y-4 rounded border bg-white p-4" onSubmit={e => { e.preventDefault(); void save(); }}>
      <h3 className="font-semibold">{adding ? 'Add' : 'Edit'} {draft.group === 'Reprocessed' ? 'RP' : draft.group} WIP</h3>
      {warnings.length > 0 && <div role="alert" className="text-amber-800"><p>Review differences found in the worksheet summary.</p>
        <ul className="list-disc pl-5">{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></div>}
      <fieldset disabled={busy} className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <label>As of<input required type="date" className={ENTRY_INPUT} value={draft.asOf}
            onChange={e => {
              const savedMonth = snapshots.find(s => s.id === editingId)?.month;
              if (savedMonth && e.target.value && e.target.value.slice(0, 7) !== savedMonth) {
                setError('The date must stay within the saved month. Add a new entry for another month.'); return;
              }
              setError(''); setDraft({ ...draft, asOf: e.target.value });
            }} /></label>
          <label>Unit<input required maxLength={30} className={ENTRY_INPUT} value={draft.unit}
            onChange={e => setDraft({ ...draft, unit: e.target.value })} /></label>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label>Additional category<input className={ENTRY_INPUT} maxLength={100} value={categoryName}
            placeholder={draft.group === 'Virgin' ? 'e.g. Color Plain / PP' : 'e.g. HD-Yellow'}
            onChange={e => setCategoryName(e.target.value)} /></label>
          <button type="button" className="rounded border px-3 py-2" onClick={addCategory}>Add category</button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label>Manage category<select className={ENTRY_INPUT} value={managedCategory} onChange={e => {
            setManagedCategory(e.target.value); setReplacementName(e.target.value);
          }}><option value="">Select category</option>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
          {managedCategory && <>
            <label>Category name<input className={ENTRY_INPUT} maxLength={100} value={replacementName}
              onChange={e => setReplacementName(e.target.value)} /></label>
            <button type="button" className="rounded border px-3 py-2" onClick={renameCategory}>Rename</button>
            <button type="button" disabled={categories.length <= 1} className="rounded border border-red-600 px-3 py-2 text-red-700"
              onClick={removeCategory}>Remove category</button>
          </>}
        </div>
        <section className="wip-entry-grid" aria-label="WIP quantity details">
          <div className="wip-grid-heading">
            <div><h4>Quantity details</h4><p>Enter quantities by size and customer. Scroll to see all categories.</p></div>
            <button type="button" disabled={draft.details.length >= 1000} className="wip-add-detail"
              onClick={() => setDraft({ ...draft, details: [...draft.details, blankDetail()] })}>
              <Plus size={16} aria-hidden="true" /> Add row
            </button>
          </div>
          <div className="wip-grid-scroll" tabIndex={0} role="region" aria-label="Scrollable WIP quantity table">
            <table><thead><tr>
              <th className="wip-index">#</th><th className="wip-size">Size</th><th className="wip-customer">Customer</th>
              {categories.map(c => {
                const parts = c.includes(' / ') ? c.split(' / ') : c.includes('-') ? c.split('-') : [c];
                return <th key={c} className="wip-category"><span>{parts[0]}</span>{parts.length > 1 && <small>{parts.slice(1).join('-')}</small>}</th>;
              })}
              <th className="wip-action">Action</th>
            </tr></thead><tbody>{draft.details.map((r, i) => <tr key={i}>
              <td className="wip-index">{i + 1}</td>
              {(['size', 'customer'] as const).map(field => <td key={field} className={field === 'size' ? 'wip-size' : 'wip-customer'}>
                <input aria-label={`${field} row ${i + 1}`} maxLength={200} placeholder={field === 'size' ? 'Size' : 'Customer'}
                  value={r[field]} onChange={e => updateDetail(i, field, e.target.value)} /></td>)}
              {categories.map(c => <td key={c} className="wip-category"><input aria-label={`${c} row ${i + 1}`}
                type="number" min="0" step="0.000001" placeholder="0"
                value={r.quantities[c] ?? ''} onChange={e => setDraft({ ...draft,
                  details: draft.details.map((row, n) => n === i ? { ...row, quantities: { ...row.quantities, [c]: e.target.value } } : row) })} /></td>)}
              <td className="wip-action"><button type="button" className="wip-remove-row"
                aria-label={`Remove row ${i + 1}`} title="Remove row" onClick={() => removeDetail(i)}>
                <Trash2 size={16} aria-hidden="true" />
              </button></td>
            </tr>)}</tbody></table>
          </div>
        </section>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>
          {['Category', 'Quantity', 'COP / unit', 'Total COP'].map(c => <th key={c} className="p-2">{c}</th>)}
        </tr></thead><tbody>{preview.map(r => <tr key={r.category} className="border-t">
          <td className="p-2">{r.category}</td><td className="p-2">{format(r.quantity)}</td>
          <td className="p-2"><input aria-label={`COP for ${r.category}`} type="number" min="0" step="0.000001" className="w-32 rounded border p-1"
            value={r.rate ?? ''} onChange={e => setDraft({ ...draft, rates: { ...draft.rates, [r.category]: e.target.value || null } })} /></td>
          <td className="p-2">{r.total === null ? 'Rate required' : format(r.total)}</td>
        </tr>)}</tbody><tfoot><tr className="border-t font-semibold"><td className="p-2">Total</td>
          <td className="p-2">{format(preview.reduce((n, r) => n + r.quantity, 0))}</td><td />
          <td className="p-2">{preview.some(r => r.total === null) ? 'Rate required' : format(preview.reduce((n, r) => n + (r.total ?? 0), 0))}</td>
        </tr></tfoot></table></div>
        <button type="button" disabled={!costingAvailable} className="rounded border px-3 py-2" onClick={toggleCosting}>
          {showCosting ? 'Hide costing breakdown' : 'Show costing breakdown'}
        </button>
        {!costingAvailable && <p className="text-sm text-gray-600">Costing breakdown requires the updated backend.</p>}
        {showCosting && <div className="space-y-2">
          <p className="text-sm">Enter selling prices and costs per unit. VAT, LED and margin percentages are editable for each category.</p>
          <div className="overflow-x-auto"><table className="text-left text-sm"><thead><tr>
            {['Category', ...costFields.map(f => f[1]), 'After VAT', 'After LED', 'Margin price', 'COP-WIP', 'Total WIP'].map(h =>
              <th key={h} className="whitespace-nowrap p-2">{h}</th>)}
          </tr></thead><tbody>{preview.map(r => {
            const values = draft.costing?.[r.category] ?? defaultCosting(draft.group);
            const calculated = calculateCost(values, r.quantity);
            return <tr key={r.category} className="border-t"><td className="whitespace-nowrap p-2">{r.category}</td>
              {costFields.map(([field, label]) => <td key={field} className="p-1"><input
                aria-label={`${label} for ${r.category}`} type="number" min="0" step="0.000001"
                className="w-24 rounded border p-1" value={values[field] ?? ''}
                onChange={e => updateCost(r.category, field, e.target.value)} /></td>)}
              {[calculated?.afterVat, calculated?.afterLed, calculated?.marginPrice, calculated?.copWip, calculated?.total].map((v, i) =>
                <td key={i} className="p-2">{v == null ? '—' : format(v)}</td>)}
            </tr>;
          })}</tbody></table></div>
        </div>}
        <div className="flex gap-3"><button className="rounded bg-navy px-4 py-2 text-white">Save WIP</button>
          <button type="button" onClick={() => { setDraft(null); setError(''); setNotice(''); setCategoryName(''); setWarnings([]); }}>Cancel</button></div>
      </fieldset>
    </form>}
  </section>;
}
