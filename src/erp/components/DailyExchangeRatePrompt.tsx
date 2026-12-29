import { useState } from 'react';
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
  if (!user || user.id.startsWith('demo-') || !access.loaded || !access.writable) return null;
  if (!busy && !error && (confirmed || usdRateAt(rates, date)?.date === date)) return null;

  return <form className="flex flex-wrap items-end gap-3 border-b border-slate-200 bg-white px-5 py-3" onSubmit={async event => {
    event.preventDefault();
    if (busy || !Number.isFinite(Number(rate)) || Number(rate) <= 0) return;
    setBusy(true);
    setError('');
    try {
      await refresh('exchange-rates');
      setRates(rows => usdRateAt(rows, date)?.date === date ? rows : [...rows, {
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
    <label className="text-sm font-medium">Today's exchange rate · UGX per USD
      <input className="mt-1 block rounded-md border px-3 py-2" type="number" min="0.000001" max="1000000000000" step="any" required value={rate} onChange={event => setRate(event.target.value)} disabled={busy} />
    </label>
    <button className="rounded-md border px-3 py-2" disabled={busy}>{busy ? 'Saving…' : 'Save daily rate'}</button>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </form>;
}
