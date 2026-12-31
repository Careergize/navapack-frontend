import { useEffect, useState } from 'react';
import axios from 'axios';
import { api } from '@erp/lib/api';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { today } from '@erp/lib/salesOrders';
import { blankDetail, blankRates, calculateCost, defaultCosting, type CostField, type WipDraft, type WipGroup, type WipSnapshot } from './wipMonthly';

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
  const [categoryName, setCategoryName] = useState('');
  const [showCosting, setShowCosting] = useState(false);
  const [costingAvailable, setCostingAvailable] = useState(false);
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
    void api.get<{ costing: boolean }>('/work-in-progress/monthly/capabilities/')
      .then(({ data }) => setCostingAvailable(data.costing === true)).catch(() => setCostingAvailable(false));
  }, []);
  function edit(target: WipGroup, append = false) {
    const saved = snapshots.find(s => s.month === month && s.group === target);
    if (append && saved && saved.details.length >= 1000) {
      setError('This month already has the maximum of 1,000 detail rows.');
      return;
    }
    setError(''); setNotice(''); setCategoryName('');
    setShowCosting(!!saved && Object.keys(saved.costing ?? {}).length > 0);
    setGroup(target);
    setEditingId(saved?.id ?? null);
    setAdding(append);
    const next = saved ? structuredClone(saved) : empty(target, `${month}-01`);
    if (append && saved) next.details.push(blankDetail());
    setDraft(next);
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
        <button type="button" disabled={busy} onClick={() => { setBusy(true); void load().catch(fail).finally(() => setBusy(false)); }} className="rounded border px-4 py-2">Refresh</button>
        <button type="button" disabled={busy || !snapshots.some(s => s.month === month)} onClick={() => void download()}
          className="rounded border px-4 py-2">Download month as Excel</button>
      </div>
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
      <fieldset disabled={busy} className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <label>As of<input required type="date" disabled={editingId !== null} className={ENTRY_INPUT} value={draft.asOf}
            onChange={e => setDraft({ ...draft, asOf: e.target.value })} /></label>
          <label>Unit<input required maxLength={30} className={ENTRY_INPUT} value={draft.unit}
            onChange={e => setDraft({ ...draft, unit: e.target.value })} /></label>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label>Additional category<input className={ENTRY_INPUT} maxLength={100} value={categoryName}
            placeholder={draft.group === 'Virgin' ? 'e.g. Color Plain / PP' : 'e.g. HD-Yellow'}
            onChange={e => setCategoryName(e.target.value)} /></label>
          <button type="button" className="rounded border px-3 py-2" onClick={addCategory}>Add category</button>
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
          <button type="button" onClick={() => { setDraft(null); setError(''); setNotice(''); setCategoryName(''); }}>Cancel</button></div>
      </fieldset>
    </form>}
  </section>;
}
