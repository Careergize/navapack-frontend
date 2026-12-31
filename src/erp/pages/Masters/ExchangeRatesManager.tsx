import { NumberInput } from '@erp/components/ui/NumberInput';
import { useState } from 'react';
import { DateInput } from '../../../components/DateInput';
import { useAuth } from '@erp/context/AuthContext';
import { useSharedEntry, useSharedEntryAccess, useConfirmSharedSave, useRefreshSharedEntry } from '@erp/context/SharedEntriesContext';
import { usdRateAt } from '@erp/lib/exchangeRates';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import type { ExchangeRate } from '@erp/types';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';

export function ExchangeRatesManager() {
  const [rates, setRates] = useSharedEntry<ExchangeRate[]>('exchange-rates', []);
  const access = useSharedEntryAccess('exchange-rates');
  const confirm = useConfirmSharedSave(), refresh = useRefreshSharedEntry();
  const { user } = useAuth();
  const today = new Date().toLocaleDateString('en-CA');
  const [rate, setRate] = useState(''), [date, setDate] = useState(today);
  const [correctionOf, setCorrectionOf] = useState<string>();
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const current = usdRateAt(rates, today);
  const canCorrect = ['admin', 'accounts'].includes(user?.role ?? '');
  const savedForDate = rates.some(r => r.currency === 'USD' && (!r.targetCurrency || r.targetCurrency === 'UGX') && r.date === date);
  return <section className="space-y-4"><h2 className="text-xl font-semibold">USD exchange rate</h2>
    <p>Enter the UGX value of 1 USD. Sales and accounting use the saved rate effective on the document date. Costing keeps its own rate entry.</p>
    <p className="font-medium">Current rate: {current ? `1 USD = ${current.rate.toLocaleString()} UGX · ${formatDisplayDate(current.date)}` : 'No rate saved'}</p>
    <form className="flex flex-wrap items-end gap-3" onSubmit={async e => {
      e.preventDefault(); setError(''); setNotice('');
      if (!Number.isFinite(Number(rate)) || Number(rate) <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError('Enter a positive USD rate and a valid effective date.'); return; }
      setBusy(true);
      try { await refresh('exchange-rates'); setRates(rows => [...rows, { id: crypto.randomUUID(), currency: 'USD', targetCurrency: 'UGX', rate: Number(rate), date, enteredBy: user?.name ?? '', ...(correctionOf ? { correctionOf } : {}) }]); await confirm(); setRate(''); setCorrectionOf(undefined); setNotice(correctionOf ? 'Rate correction saved. Earlier rate history is retained.' : 'USD exchange rate saved.'); }
      catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save the rate.'); } finally { setBusy(false); }
    }}>
      <label>1 USD in UGX<NumberInput required min="0.000001" step="any" value={rate} onChange={e => setRate(e.target.value)} disabled={!access.writable || busy} className={ENTRY_INPUT}/></label>
      <label>Effective date<DateInput required value={date} onValueChange={value => { setDate(value); setCorrectionOf(undefined); }} disabled={!access.writable || busy} className={ENTRY_INPUT}/></label>
      <button disabled={!access.writable || busy || (savedForDate && (!correctionOf || !canCorrect))} className="rounded border px-4 py-2">{busy ? 'Saving…' : correctionOf ? 'Save correction' : 'Save USD rate'}</button>
    </form>
    {!access.loaded && <p role="status">Loading exchange rates…</p>}
    {access.loaded && !canCorrect && <p>Anyone authenticated can save a rate for a date that has no rate yet. Accounts or an admin can append corrections to saved dates.</p>}
    {(error || access.error) && <p role="alert" className="text-red-700">{error || access.error}</p>}{notice && <p role="status">{notice}</p>}
    <button disabled={busy} className="rounded border px-4 py-2" onClick={async () => { try { await refresh('exchange-rates'); } catch { setError('Unable to refresh exchange rates.'); } }}>Refresh rates</button>
    <p className="text-sm">Rate history is retained. Saving a new rate does not change existing documents.</p>
    <table className="w-full text-left text-sm"><thead><tr><th className="p-2">Effective date</th><th className="p-2">1 USD in UGX</th><th className="p-2">Entered by</th><th className="p-2">Action</th></tr></thead><tbody>{rates.filter(r => r.currency === 'USD' && (!r.targetCurrency || r.targetCurrency === 'UGX')).map((r, index) => ({ ...r, index })).sort((a, b) => b.date.localeCompare(a.date) || b.index - a.index).map(r => <tr key={r.id} className="border-t"><td className="p-2">{formatDisplayDate(r.date)}</td><td className="p-2">{r.rate.toLocaleString()}</td><td className="p-2">{r.enteredBy}</td><td className="p-2"><button type="button" disabled={!access.writable || busy} className="underline" onClick={() => { setDate(r.date); setRate(String(r.rate)); setCorrectionOf(r.id); setNotice(`Loaded ${formatDisplayDate(r.date)} for correction. Saving appends a revised rate.`); }}>Edit / correct</button></td></tr>)}</tbody></table>
  </section>;
}
