import { useEffect, useState } from 'react';
import axios from 'axios';
import type { Worksheet } from 'exceljs';
import { api } from '@erp/lib/api';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { today } from '@erp/lib/salesOrders';
import { blankDetail, blankRates, readWipSheet, sheetInfo, type WipDraft, type WipGroup, type WipSnapshot } from './wipMonthly';

const groups: WipGroup[] = ['Virgin', 'Reprocessed'];
const format = (value: string | number) => Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const empty = (group: WipGroup, date: string): WipDraft => ({
  group, asOf: date, unit: 'kg', version: 0, details: [blankDetail()], rates: blankRates(group),
});

export function WipMonthlyPanel({ writable }: { writable: boolean }) {
  const [snapshots, setSnapshots] = useState<WipSnapshot[]>([]);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [group, setGroup] = useState<WipGroup>('Virgin');
  const [draft, setDraft] = useState<WipDraft | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [sheets, setSheets] = useState<Worksheet[]>([]);
  const [sheetName, setSheetName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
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
  }, []);
  function edit() {
    setError(''); setNotice(''); setWarnings([]);
    setEditingId(current?.id ?? null);
    setDraft(current ? structuredClone(current) : empty(group, `${month}-01`));
  }
  async function openFile(file: File) {
    setError(''); setNotice(''); setSheets([]); setSheetName('');
    if (file.size > 5 * 1024 * 1024) { setError('Select an XLSX file under 5 MB.'); return; }
    setBusy(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(await file.arrayBuffer());
      const found = book.worksheets.filter(s => sheetInfo(s));
      if (!found.length) throw new Error('No dated Virgin or RP sheets were found.');
      setSheets(found); setSheetName(found[0].name);
    } catch (cause) { fail(cause); } finally { setBusy(false); }
  }
  function importSheet() {
    setError(''); setNotice('');
    try {
      const sheet = sheets.find(s => s.name === sheetName);
      if (!sheet) return;
      const { warnings: checks, ...next } = readWipSheet(sheet);
      setWarnings(checks);
      const existing = snapshots.find(s => s.month === next.asOf.slice(0, 7) && s.group === next.group);
      setEditingId(existing?.id ?? null);
      setDraft({ ...next, version: existing?.version ?? 0 });
      setMonth(next.asOf.slice(0, 7)); setGroup(next.group);
      setNotice(existing ? 'Review before replacing the saved snapshot for this month and group.' : 'Review quantities and COP rates before saving.');
    } catch (cause) { fail(cause); }
  }
  async function save() {
    if (!draft) return;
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
        {writable && <button type="button" disabled={busy || !month} onClick={edit} className="rounded border px-4 py-2">{current ? 'Edit snapshot' : 'Create snapshot'}</button>}
        <button type="button" disabled={busy} onClick={() => { setBusy(true); void load().catch(fail).finally(() => setBusy(false)); }} className="rounded border px-4 py-2">Refresh</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.map(g => {
          const saved = snapshots.find(s => s.month === month && s.group === g);
          return <button key={g} type="button" onClick={() => setGroup(g)} className="rounded border bg-white p-3 text-left">
            <strong>{g === 'Reprocessed' ? 'RP' : g} total</strong>
            <span className="block text-sm">{saved ? `${format(saved.totalQuantity)} ${saved.unit} · COP value ${format(saved.totalValue)}` : 'No snapshot'}</span>
          </button>;
        })}
      </div>
      {(() => {
        const saved = snapshots.filter(s => s.month === month);
        return saved.length === 2 && saved[0].unit === saved[1].unit
          ? <p className="font-semibold">Combined total · {format(saved.reduce((n, s) => n + Number(s.totalQuantity), 0))} {saved[0].unit} · COP value {format(saved.reduce((n, s) => n + Number(s.totalValue), 0))}</p>
          : null;
      })()}
      {writable && <details className="rounded border bg-white p-3">
        <summary className="cursor-pointer font-medium">Import a WIP workbook</summary>
        <p className="my-2 text-sm">Select a dated Virgin or RP sheet, review its quantities and rates, then save it to its month.</p>
        <input type="file" accept=".xlsx" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void openFile(file); }} />
        {sheets.length > 0 && <div className="mt-3 flex flex-wrap gap-3">
          <select aria-label="Workbook sheet" className={ENTRY_INPUT} value={sheetName} onChange={e => setSheetName(e.target.value)}>
            {sheets.map(s => <option key={s.name}>{s.name}</option>)}
          </select>
          <button type="button" disabled={busy} onClick={importSheet} className="rounded border px-3 py-2">Review sheet</button>
        </div>}
      </details>}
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
      </> : <p>No {group === 'Reprocessed' ? 'RP' : group} snapshot saved for this month.</p>}
    </>}
    {draft && <form className="space-y-4 rounded border bg-white p-4" onSubmit={e => { e.preventDefault(); void save(); }}>
      <h3 className="font-semibold">{editingId ? 'Edit' : 'Create'} {draft.group} snapshot</h3>
      {warnings.length > 0 && <div role="alert" className="text-amber-800"><p>Review differences found in the worksheet summary.</p>
        <ul className="list-disc pl-5">{warnings.map(w => <li key={w}>{w}</li>)}</ul></div>}
      <fieldset disabled={busy} className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <label>As of<input required type="date" disabled={editingId !== null} className={ENTRY_INPUT} value={draft.asOf}
            onChange={e => setDraft({ ...draft, asOf: e.target.value })} /></label>
          <label>Unit<input required maxLength={30} className={ENTRY_INPUT} value={draft.unit}
            onChange={e => setDraft({ ...draft, unit: e.target.value })} /></label>
        </div>
        <div className="overflow-x-auto"><table className="text-left text-sm"><thead><tr>
          {['Size', 'Customer', ...categories, ''].map((c, i) => <th key={i} className="whitespace-nowrap p-2">{c}</th>)}
        </tr></thead><tbody>{draft.details.map((r, i) => <tr key={i} className="border-t">
          {(['size', 'customer'] as const).map(field => <td key={field}><input aria-label={`${field} row ${i + 1}`} maxLength={200}
            className="w-28 rounded border p-1" value={r[field]} onChange={e => updateDetail(i, field, e.target.value)} /></td>)}
          {categories.map(c => <td key={c}><input aria-label={`${c} row ${i + 1}`} type="number" min="0" step="0.000001"
            className="w-24 rounded border p-1" value={r.quantities[c] ?? ''} onChange={e => setDraft({ ...draft,
              details: draft.details.map((row, n) => n === i ? { ...row, quantities: { ...row.quantities, [c]: e.target.value } } : row) })} /></td>)}
          <td><button type="button" disabled={draft.details.length === 1} onClick={() => setDraft({ ...draft, details: draft.details.filter((_, n) => n !== i) })}>Remove</button></td>
        </tr>)}</tbody></table></div>
        <button type="button" disabled={draft.details.length >= 1000} className="rounded border px-3 py-2" onClick={() => setDraft({ ...draft, details: [...draft.details, blankDetail()] })}>Add detail row</button>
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
        <div className="flex gap-3"><button className="rounded bg-navy px-4 py-2 text-white">{editingId ? 'Save changes' : 'Save snapshot'}</button>
          <button type="button" onClick={() => { setDraft(null); setError(''); setNotice(''); setWarnings([]); }}>Cancel</button></div>
      </fieldset>
    </form>}
  </section>;
}
