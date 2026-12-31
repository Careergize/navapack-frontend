import { useUnits } from '@erp/lib/unitsApi';
import { newWipDetails, WipProductFields, type WipDetails } from './WipProductFields';
import { NumberInput } from '@erp/components/ui/NumberInput';
import { WipMonthlyPanel } from './WipMonthlyPanel';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { TableSearch } from '@erp/components/ui/TableSearch';
import { useConfirmSharedSave, useRefreshSharedEntry, useSharedEntry, useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import { api } from '@erp/lib/api';
import { inventoryError } from '@erp/lib/rawInventoryApi';
import { useInventory } from '@erp/context/InventoryContext';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { matchesTableSearch } from '@erp/lib/tableSearch';
import { useAuth } from '@erp/context/AuthContext';

type Wip = WipDetails & {
  id: string; quantity: string; cop: string; quotationSource?: { quotationId: string };
  transfers?: { id: string; quantity: string }[];
  approvalStatus?: 'Draft' | 'Pending' | 'Approved' | 'Rejected';
  approvalHistory?: { id: string; action: string; outcome: string; actorName: string; at: string; reason: string }[];
};
const remaining = (row: Wip) => Math.round((Number(row.quantity) - (row.transfers ?? []).reduce((sum, move) => sum + Number(move.quantity), 0)) * 1e6) / 1e6;

export function WorkInProgress() {
  const { user } = useAuth();
  const access = useSharedEntryAccess('work-in-progress');
  const [view, setView] = useState<'monthly' | 'live'>(() => ['project_manager', 'production_manager'].includes(user?.role ?? '') ? 'live' : 'monthly');
  return <section className="min-w-0 space-y-4">
    <h1 className="text-2xl font-semibold text-navy">Work in Progress</h1>
    <nav aria-label="WIP views" className="flex gap-2">
      {([['monthly', 'Monthly valuation'], ['live', 'Live WIP batches']] as const).map(([key, label]) =>
        <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
          className={`rounded border px-4 py-2 ${view === key ? 'bg-navy text-white' : ''}`}>{label}</button>)}
    </nav>
    {view === 'monthly' ? <WipMonthlyPanel writable={access.writable} /> : <LiveWip />}
  </section>;
}

function LiveWip() {
  const [rows, setRows] = useSharedEntry<Wip[]>('work-in-progress', []);
  const access = useSharedEntryAccess('work-in-progress');
  const confirm = useConfirmSharedSave();
  const { finishedProducts, reloadFinished } = useInventory();
  const { user } = useAuth();
  const canReview = ['admin', 'project_manager', 'production_manager'].includes(user?.role ?? '');
  const refresh = useRefreshSharedEntry();
  const { units, error: unitError } = useUnits();
  const [transfer, setTransfer] = useState<{ row: Wip; requestId: string; quantity: string }>();
  const [notice, setNotice] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [draft, setDraft] = useState<Wip>();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(50);
  const results = rows.filter(row => matchesTableSearch(query, [...Object.values(row), formatDisplayDate(row.date)]));
  async function postTransfer(event: FormEvent) {
    event.preventDefault();
    if (!transfer || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await confirm();
      await api.post('/work-in-progress/transfers/', { rowId: transfer.row.id, requestId: transfer.requestId, quantity: transfer.quantity });
      await refresh('work-in-progress');
      await reloadFinished();
      setTransfer(undefined);
      setUncertain(false);
      setNotice('Completed quantity transferred to Finished Goods.');
    } catch (cause) {
      const status = (cause as { response?: { status?: number } })?.response?.status;
      setUncertain(!status || status >= 500);
      setError(inventoryError(cause));
    } finally {
      setBusy(false);
    }
  }
  function add() {
    setError('');
    setDraft({ ...newWipDetails(), id: crypto.randomUUID(), quantity: '', cop: '' });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    const next = { ...draft, code: draft.code.trim(), stage: draft.stage.trim(), unit: draft.unit.trim() };
    setBusy(true);
    setError('');
    try {
      const saved = { ...next, approvalStatus: next.transfers?.length ? next.approvalStatus : 'Draft' as const };
      setRows(current => current.some(row => row.id === saved.id)
        ? current.map(row => row.id === saved.id ? saved : row) : [...current, saved]);
      await confirm();
      setDraft(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save work in progress.');
    } finally {
      setBusy(false);
    }
  }

  async function review(row: Wip, action: 'submit' | 'approve' | 'reject') {
    const reason = action === 'reject' ? window.prompt('Reason for rejecting this WIP batch?') : '';
    if (action === 'reject' && !reason?.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await confirm();
      await api.post('/work-in-progress/review/', { rowId: row.id, requestId: crypto.randomUUID(), action, reason: reason ?? '' });
      await refresh('work-in-progress');
      setNotice(action === 'submit' ? 'WIP batch submitted for review.' : action === 'approve' ? 'WIP batch approved. Approved quantity can now transfer to Finished Goods.' : 'WIP batch rejected. Edit it and resubmit when corrected.');
    } catch (cause) { setError(inventoryError(cause)); }
    finally { setBusy(false); }
  }

  return <section className="min-w-0 space-y-4">
    <header className="flex flex-wrap justify-between gap-3"><h1 className="text-2xl font-semibold text-navy">Work in Progress</h1>
      <button type="button" disabled={!access.writable || busy || !!draft || !!transfer} className="rounded border px-3 py-2" onClick={add}>Add WIP</button>
    </header>
    {(error || access.error) && <p role="alert" className="text-red-700">{error || access.error}</p>}
    {notice && <p role="status">{notice}</p>}
    {transfer && <form className="space-y-3 rounded border bg-white p-4" onSubmit={postTransfer}>
      <h2 className="font-semibold">Transfer completed stock · {transfer.row.code}</h2>
      <p>{remaining(transfer.row)} {transfer.row.unit} remaining in this batch.</p>
      <label>Completed quantity<NumberInput required min="0.000001" max={remaining(transfer.row)} step="0.000001"
        className={ENTRY_INPUT} readOnly={uncertain} disabled={busy} value={transfer.quantity} onChange={event => setTransfer({ ...transfer, quantity: event.target.value })} /></label>
      <button className="rounded bg-navy px-3 py-2 text-white" disabled={busy}>{uncertain ? 'Retry same transfer' : 'Transfer to Finished Goods'}</button>
      <button type="button" className="ml-3 underline" disabled={busy || uncertain} onClick={() => setTransfer(undefined)}>Cancel</button>
      {uncertain && <p role="status">The result is unconfirmed. Retry the same transfer to check it safely.</p>}
    </form>}
    {draft && <form onSubmit={save} className="space-y-3 rounded border bg-white p-4">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <WipProductFields<Wip> value={draft} onChange={setDraft} locked={!!draft.transfers?.length} finishedProducts={finishedProducts} units={units} />
        <label>Batch quantity<NumberInput min="0" step="0.000001" className={ENTRY_INPUT} readOnly={!!draft.transfers?.length} value={draft.quantity}
          onChange={event => setDraft({ ...draft, quantity: event.target.value })} /></label>
        <label>COP per unit<NumberInput min="0" step="0.000001" className={ENTRY_INPUT} value={draft.cop}
          onChange={event => setDraft({ ...draft, cop: event.target.value })} /></label>
      </fieldset>
      {unitError && <p role="alert">{unitError}</p>}
      <div className="flex gap-3">
        <button className="rounded bg-navy px-3 py-2 text-white" disabled={busy}>Save WIP</button>
        <button type="button" className="underline" disabled={busy} onClick={() => setDraft(undefined)}>Cancel</button>
      </div>
    </form>}
    <div tabIndex={0} role="region" aria-label="Scrollable work in progress table" className="overflow-x-auto rounded border bg-white">
      <table data-custom-search className="w-full min-w-[1100px] text-left text-sm">
        <thead><tr>{['Product code', 'Date', 'Size', 'Customer / description', 'Group', 'Grade / colour', 'Finish', 'Quantity', 'COP / unit',
          'Total COP', 'Stage', 'Finished product', 'Review status', 'Remarks', 'Actions'].map(header => <th key={header} scope="col" className="p-3">{header}</th>)}</tr></thead>
        <tbody>{results.slice(0, limit).map(row => <tr key={row.id} className="border-t">
          {[row.code, formatDisplayDate(row.date), row.size, row.customer, row.group, row.grade, row.finish,
            row.quantity === '' ? '' : `${row.quantity} ${row.unit}`, row.cop,
            row.quantity && row.cop ? (Number(row.quantity) * Number(row.cop)).toLocaleString('en-IN', {maximumFractionDigits: 2}) : '',
            row.stage].map((value, index) => <td key={index} className="p-3">{value || '—'}</td>)}
          <td className="p-3">{row.finishedProductId
            ? <Link className="underline" to="/stock">{finishedProducts.find(product => product.id === row.finishedProductId)?.itemDetails ?? row.finishedProductId}</Link>
            : '—'}</td>
          <td className="p-3">{row.approvalStatus ?? 'Draft'}{row.approvalHistory?.at(-1)?.actorName && <span className="block text-xs text-gray-500">{row.approvalHistory.at(-1)?.actorName}</span>}</td>
          <td className="p-3">{row.remarks || '—'}</td>
          <td className="space-y-1 p-3"><button type="button" className="underline" disabled={!access.writable || busy || !!draft || !!transfer || ['Pending', 'Approved'].includes(row.approvalStatus ?? '')}
            onClick={() => { setDraft(row); window.scrollTo({ top: 0 }); }}>Edit</button>
            {row.quotationSource && <Link to={`/quotations/${row.quotationSource.quotationId}`} className="block underline">Source quotation</Link>}
            {row.quotationSource && !row.quantity && <p className="text-xs">Planned</p>}
            {row.quantity !== '' && <p className="text-xs">{remaining(row)} {row.unit} remaining</p>}
            {access.writable && row.approvalStatus !== 'Pending' && row.approvalStatus !== 'Approved' && <button type="button" className="block underline" disabled={busy || !!draft || !!transfer}
              onClick={() => void review(row, 'submit')}>{row.approvalStatus === 'Rejected' ? 'Correct and resubmit' : 'Submit for review'}</button>}
            {canReview && row.approvalStatus === 'Pending' && <><button type="button" className="block underline" disabled={busy || !!draft || !!transfer} onClick={() => void review(row, 'approve')}>Approve WIP transfer</button>
              <button type="button" className="block text-red-700 underline" disabled={busy || !!draft || !!transfer} onClick={() => void review(row, 'reject')}>Reject</button></>}
            {row.finishedProductId && row.approvalStatus === 'Approved' && remaining(row) > 0 && <button type="button" className="block underline" disabled={!access.writable || busy || !!draft || !!transfer}
              onClick={() => { setError(''); setTransfer({ row, requestId: crypto.randomUUID(), quantity: '' }); window.scrollTo({ top: 0 }); }}>Transfer completed quantity</button>}
          </td>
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
