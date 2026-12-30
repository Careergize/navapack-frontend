import { NumberInput } from '@erp/components/ui/NumberInput';
import { useState, type FormEvent } from 'react';
import { Card } from '@erp/components/ui/Card';
import { useSharedEntry, useSharedEntryAccess, useConfirmSharedSave } from '@erp/context/SharedEntriesContext';

export type RMPrice = { id: string; label: string; bagPrice: number; bagWeight?: number; vatPercent?: number | null; ledtUgxPerKg?: number | null };
const amount = (value: number) => value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inputClass = 'mt-1 block w-full rounded-card border border-gray-200 px-3 py-2 text-sm';

export function RawMaterialPrices({ onCreated }: { onCreated?: (id: string) => void } = {}) {
  const [rows, setRows] = useSharedEntry<RMPrice[]>('rm-prices', []);
  const access = useSharedEntryAccess('rm-prices');
  const [settings] = useSharedEntry<{ bagWeight?: number }>('rm-price-settings', {});
  const confirmSave = useConfirmSharedSave();
  const [editing, setEditing] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [price, setPrice] = useState('');
  const [inputs, setInputs] = useState<{ weight: string; vat: string; ledt: string }>();
  const previous = rows.at(-1);
  const values = inputs ?? {
    weight: String(previous?.bagWeight ?? settings.bagWeight ?? 25),
    vat: previous?.vatPercent === null ? '' : String(previous?.vatPercent ?? 18),
    ledt: String(previous?.ledtUgxPerKg ?? ''),
  };
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  function reset() { setEditing(null); setLabel(''); setPrice(''); setInputs(undefined); }
  async function save(event: FormEvent) {
    event.preventDefault();
    const bagPrice = Number(price);
    const bagWeight = Number(values.weight);
    const vatPercent = values.vat === '' ? null : Number(values.vat);
    const ledtUgxPerKg = values.ledt === '' ? null : Number(values.ledt);
    if (!label.trim() || !price.trim() || !Number.isFinite(bagPrice) || bagPrice < 0 || !bagWeight || !Number.isFinite(bagWeight) || bagWeight <= 0 || !Number.isFinite(bagPrice / bagWeight) || [vatPercent, ledtUgxPerKg].some(value => value !== null && (!Number.isFinite(value) || value < 0))) {
      setError('Enter a material label, positive bag weight and valid nonnegative prices and charges.'); return;
    }
    setSaving(true); setError('');
    try {
      const row = { id: editing ?? crypto.randomUUID(), label: label.trim(), bagPrice, bagWeight, vatPercent, ledtUgxPerKg };
      setRows(current => editing ? current.map(item => item.id === editing ? row : item) : [...current, row]);
      await confirmSave(); if (!editing) onCreated?.(row.id); reset();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save RM price.'); }
    finally { setSaving(false); }
  }
  return <section className="mt-4 space-y-4" aria-label="Local Purchases">
    <h3 className="text-lg font-semibold text-navy">Local Purchases</h3>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <Card>
      <h4 className="text-lg font-semibold text-navy">Material prices</h4>
      <p className="mt-1 text-sm text-gray-500">Enter the bag price and weight for this row. If VAT applies, the bag price includes it. Blank VAT or LEDT is skipped.</p>
      {access.loaded && !access.writable && <p className="mt-2 text-sm text-gray-500">Admin and Accounts can maintain RM prices.</p>}
      <form onSubmit={save} className="mt-4">
        <fieldset disabled={!access.writable || saving} className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
          <label className="text-sm">Row Labels<input required value={label} onChange={e => setLabel(e.target.value)} className={inputClass} /></label>
          <label className="text-sm">Price per Bag<NumberInput required min="0" step="any" value={price} onChange={e => setPrice(e.target.value)} className={inputClass} /></label>
          {([['weight', 'Bag weight (kg)'], ['vat', 'VAT (%, optional)'], ['ledt', 'LEDT (UGX/kg, optional)']] as const)
            .map(([key, title]) => <label key={key} className="text-sm">{title}<NumberInput min="0" step="any"
              required={key === 'weight'} value={values[key]} onChange={event => setInputs({ ...values, [key]: event.target.value })}
              className={inputClass} /></label>)}
          <button type="submit" className="rounded-card bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{saving ? 'Saving…' : editing ? 'Update RM price' : 'Add RM price'}</button>
        </fieldset>
        {editing && <button type="button" onClick={reset} disabled={saving} className="mt-3 text-sm text-blue">Cancel edit</button>}
      </form>
    </Card>
    <Card className="overflow-hidden p-0"><div className="overflow-x-auto">
      <table className="w-full min-w-[780px] text-left text-sm">
        <thead className="bg-navy text-xs text-white"><tr>{['Row Labels', 'Price per Bag', 'Per Kg', 'Net cost per kg incl. LEDT', 'Actions'].map(title => <th key={title} className="px-4 py-3 font-medium">{title}</th>)}</tr></thead>
        <tbody className="divide-y divide-gray-100">{rows.map(row => {
          const bagWeight = row.bagWeight ?? settings.bagWeight;
          const perKg = bagWeight ? row.bagPrice / bagWeight : null;
          const vat = row.vatPercent === undefined ? 18 : row.vatPercent ?? 0;
          return <tr key={row.id}>
          <td className="px-4 py-3 font-medium text-navy">{row.label}</td>
          <td className="px-4 py-3 tabular-nums">{amount(row.bagPrice)}</td>
          <td className="px-4 py-3 tabular-nums">{perKg === null ? '?' : amount(perKg)}</td>
          <td className="px-4 py-3 tabular-nums">{perKg === null ? '?' : amount(perKg / (1 + vat / 100) + (row.ledtUgxPerKg ?? 0))}</td>
          <td className="px-4 py-3"><button type="button" disabled={!access.writable || saving} className="text-blue disabled:opacity-50" onClick={() => {
            setEditing(row.id); setLabel(row.label); setPrice(String(row.bagPrice)); setError('');
            setInputs({ weight: String(bagWeight ?? 25), vat: row.vatPercent === null ? '' : String(vat),
              ledt: String(row.ledtUgxPerKg ?? '') });
          }}>Edit</button></td>
        </tr>; })}{!rows.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-500">{access.loaded ? 'No RM prices added yet.' : 'Loading RM prices…'}</td></tr>}</tbody>
      </table>
    </div></Card>
  </section>;
}
