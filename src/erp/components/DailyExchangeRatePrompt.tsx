import { NumberInput } from '@erp/components/ui/NumberInput';
import { useEffect, useState } from 'react';
import { useAuth } from '@erp/context/AuthContext';
import { useConfirmSharedSave, useRefreshSharedEntry, useSharedEntry, useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import { usdRateAt } from '@erp/lib/exchangeRates';
import type { ExchangeRate } from '@erp/types';

export function DailyExchangeRatePrompt() {
  const { user } = useAuth();
  const [rates, setRates] = useSharedEntry<ExchangeRate[]>('exchange-rates', []);
  const access = useSharedEntryAccess('exchange-rates');
  const refresh = useRefreshSharedEntry();
  const confirm = useConfirmSharedSave();
  const [rate, setRate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const savedToday = usdRateAt(rates, date)?.date === date ? usdRateAt(rates, date)?.rate : undefined;
  useEffect(() => {
    if (savedToday !== undefined && !rate) setRate(String(savedToday));
  }, [savedToday, rate]);
  useEffect(() => {
    if (!user || user.id.startsWith('demo-')) return;
    const timer = window.setInterval(() => { void refresh('exchange-rates').catch(() => undefined); }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh, user]);
  if (!user || user.id.startsWith('demo-') || !access.loaded || !access.writable) return null;
  if (savedToday !== undefined) {
    const saved = rates.filter(item => item.currency === 'USD' && (item.targetCurrency ?? 'UGX') === 'UGX' && item.date === date).at(-1);
    return <div className="border-b border-slate-200 bg-white px-5 py-3 text-sm" role="status" aria-live="polite">
      Today's exchange rate is set: 1 USD = {savedToday.toLocaleString()} UGX
      {saved?.enteredBy ? ` · Saved by ${saved.enteredBy}` : ''}. The saved rate is shared across the ERP.
    </div>;
  }
  if (confirmed && !error) return null;

  return <form className="flex flex-wrap items-end gap-3 border-b border-slate-200 bg-white px-5 py-3" onSubmit={async event => {
    event.preventDefault();
    if (busy || !Number.isFinite(Number(rate)) || Number(rate) <= 0) return;
    setBusy(true);
    setError('');
    try {
      await refresh('exchange-rates');
      setRates(rows => [...rows, {
        id: crypto.randomUUID(), currency: 'USD', targetCurrency: 'UGX', rate: Number(rate), date, enteredBy: user.name,
      }]);
      await confirm();
      setConfirmed(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save the exchange rate.');
    } finally {
      setBusy(false);
    }
  }}>
    <label className="text-sm font-medium">Today's exchange rate · UGX per USD{savedToday !== undefined ? ` (saved ${savedToday.toLocaleString()})` : ''}
      <NumberInput aria-label="Today's exchange rate in UGX per USD" className="mt-1 block rounded-md border px-3 py-2" min="0.000001" max="1000000000000" step="any" required value={rate} onChange={event => { setRate(event.target.value); setConfirmed(false); }} disabled={busy} />
    </label>
    <button className="rounded-md border px-3 py-2" disabled={busy}>{busy ? 'Saving…' : savedToday !== undefined ? 'Update today’s rate' : 'Save daily rate'}</button>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </form>;
}
