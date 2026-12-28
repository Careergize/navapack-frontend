import { WipWorkbookPreview } from './WipWorkbookPreview';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { DateInput } from '../../../components/DateInput';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { TableSearch } from '@erp/components/ui/TableSearch';
import { useConfirmSharedSave, useSharedEntry, useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import { useInventory } from '@erp/context/InventoryContext';
import { finishedGoodLabel } from '@erp/lib/finishedGoodsData';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { matchesTableSearch } from '@erp/lib/tableSearch';

type Wip = {
  id: string; code: string; size: string; customer: string; group: string; grade: string; finish: string;
  quantity: string; unit: string; cop: string; stage: string; date: string; remarks: string; finishedProductId: string;
};
const fields = [
  ['code', 'Product code'], ['size', 'Size'], ['customer', 'Customer / description'],
  ['grade', 'Grade / colour'], ['finish', 'Finish'], ['unit', 'Unit'], ['stage', 'Current stage'],
] as const;

export function WorkInProgress() {
  const [rows, setRows] = useSharedEntry<Wip[]>('work-in-progress', []);
  const access = useSharedEntryAccess('work-in-progress');
  const confirm = useConfirmSharedSave();
  const { finishedProducts } = useInventory();
  const [draft, setDraft] = useState<Wip>();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(50);
  const results = rows.filter(row => matchesTableSearch(query, [...Object.values(row), formatDisplayDate(row.date)]));
  function add() {
    setError('');
    setDraft({ id: crypto.randomUUID(), code: '', size: '', customer: '', group: 'Virgin', grade: '', finish: '',
      quantity: '', unit: 'kg', cop: '', stage: 'In progress', date: new Date().toLocaleDateString('en-CA'),
      remarks: '', finishedProductId: '' });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    const next = { ...draft, code: draft.code.trim(), stage: draft.stage.trim(), unit: draft.unit.trim() };
    setBusy(true);
    setError('');
    try {
      setRows(current => current.some(row => row.id === next.id)
        ? current.map(row => row.id === next.id ? next : row) : [...current, next]);
      await confirm();
      setDraft(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save work in progress.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="min-w-0 space-y-4">
    <header className="flex flex-wrap justify-between gap-3"><h1 className="text-2xl font-semibold text-navy">Work in Progress</h1>
      <button type="button" disabled={!access.writable || busy || !!draft} className="rounded border px-3 py-2" onClick={add}>Add WIP</button>
    </header>
    {access.writable && <WipWorkbookPreview />}
    {(error || access.error) && <p role="alert" className="text-red-700">{error || access.error}</p>}
    {draft && <form onSubmit={save} className="space-y-3 rounded border bg-white p-4">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {fields.map(([key, label]) => <label key={key}>{label}<input className={ENTRY_INPUT} maxLength={200}
          required={['code','unit','stage'].includes(key)} value={draft[key]}
          onChange={event => setDraft({ ...draft, [key]: event.target.value })} /></label>)}
        <label>Material group<select className={ENTRY_INPUT} value={draft.group} onChange={event => setDraft({ ...draft, group: event.target.value })}>
          <option>Virgin</option><option>Reprocessed</option>
        </select></label>
        <label>Date<DateInput required className={ENTRY_INPUT} value={draft.date} onValueChange={date => setDraft({ ...draft, date })} /></label>
        <label>Quantity<input type="number" min="0" step="0.000001" className={ENTRY_INPUT} value={draft.quantity}
          onChange={event => setDraft({ ...draft, quantity: event.target.value })} /></label>
        <label>COP per unit<input type="number" min="0" step="0.000001" className={ENTRY_INPUT} value={draft.cop}
          onChange={event => setDraft({ ...draft, cop: event.target.value })} /></label>
        <label>Finished product<select className={ENTRY_INPUT} value={draft.finishedProductId}
          onChange={event => setDraft({ ...draft, finishedProductId: event.target.value })}>
          <option value="">Assign later</option>
          {finishedProducts.map(product => <option key={product.id} value={product.id}>{finishedGoodLabel(product)}</option>)}
        </select></label>
        <label className="sm:col-span-2">Remarks<textarea maxLength={2000} className={ENTRY_INPUT} value={draft.remarks}
          onChange={event => setDraft({ ...draft, remarks: event.target.value })} /></label>
      </fieldset>
      <div className="flex gap-3">
        <button className="rounded bg-navy px-3 py-2 text-white" disabled={busy}>Save WIP</button>
        <button type="button" className="underline" disabled={busy} onClick={() => setDraft(undefined)}>Cancel</button>
      </div>
    </form>}
    <div tabIndex={0} role="region" aria-label="Scrollable work in progress table" className="overflow-x-auto rounded border bg-white">
      <table data-custom-search className="w-full min-w-[1100px] text-left text-sm">
        <thead><tr>{['Product code', 'Date', 'Size', 'Customer / description', 'Group', 'Grade / colour', 'Finish', 'Quantity', 'COP / unit',
          'Total COP', 'Stage', 'Finished product', 'Remarks', 'Actions'].map(header => <th key={header} scope="col" className="p-3">{header}</th>)}</tr></thead>
        <tbody>{results.slice(0, limit).map(row => <tr key={row.id} className="border-t">
          {[row.code, formatDisplayDate(row.date), row.size, row.customer, row.group, row.grade, row.finish,
            row.quantity === '' ? '' : `${row.quantity} ${row.unit}`, row.cop,
            row.quantity && row.cop ? (Number(row.quantity) * Number(row.cop)).toLocaleString('en-IN', {maximumFractionDigits: 2}) : '',
            row.stage].map((value, index) => <td key={index} className="p-3">{value || '—'}</td>)}
          <td className="p-3">{row.finishedProductId
            ? <Link className="underline" to="/stock">{finishedProducts.find(product => product.id === row.finishedProductId)?.itemDetails ?? row.finishedProductId}</Link>
            : '—'}</td>
          <td className="p-3">{row.remarks || '—'}</td>
          <td className="p-3"><button type="button" className="underline" disabled={!access.writable || busy || !!draft}
            onClick={() => { setDraft(row); window.scrollTo({ top: 0 }); }}>Edit</button></td>
        </tr>)}</tbody>
      </table>
      {!results.length && <p className="p-3 text-sm">{access.loaded ? 'No WIP records match.' : 'Loading work in progress…'}</p>}
    </div>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <TableSearch label="Search work in progress" onSearch={value => { setQuery(value); setLimit(50); }} />
      {results.length > limit && <button type="button" className="underline" onClick={() => setLimit(limit + 50)}>Show more</button>}
    </div>
  </section>;
}
