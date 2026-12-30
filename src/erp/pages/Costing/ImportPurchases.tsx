import { NumberInput } from '@erp/components/ui/NumberInput';
import { useState, type FormEvent } from 'react';
import { Card } from '@erp/components/ui/Card';
import { useSharedEntry, useSharedEntryAccess, useConfirmSharedSave } from '@erp/context/SharedEntriesContext';
import { calculateImportPrice, type ImportPrice, type ImportSettings } from '@erp/lib/importCosting';

const defaults: ImportSettings = { exchangeRate: 4600, bagWeight: 25, iflPercent: 2.5, exciseUsdPerMT: 70, transportUsd: 3900, transportWeightKg: 25500, offloadingUgxPerBag: 200, bagPriceBasis: 'landed' };
const fields = [
  ['exchangeRate', 'Ex. Rate (UGX per USD)'], ['bagWeight', 'Bag weight (kg)'], ['iflPercent', 'IFL (%, optional)'],
  ['exciseUsdPerMT', 'Excise duty (USD/MT)'], ['transportUsd', 'Transport / haulage & clearing (USD)'],
  ['ledtUgxPerKg', 'LEDT (UGX/kg, optional)'], ['vatPercent', 'VAT (%, optional)'],
  ['transportWeightKg', 'Transport allocation weight (kg)'], ['offloadingUgxPerBag', 'Offloading (UGX/bag)'],
] as const;
const inputClass = 'mt-1 block w-full rounded-card border border-gray-200 px-3 py-2 text-sm';
const format = (value: number) => value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ImportPurchases({ onCreated }: { onCreated?: (id: string) => void } = {}) {
  const [settings] = useSharedEntry<ImportSettings | null>('import-price-settings', null);
  const [rows, setRows] = useSharedEntry<ImportPrice[]>('import-prices', []);
  const access = useSharedEntryAccess('import-prices');
  const confirmSave = useConfirmSharedSave();
  const [draft, setDraft] = useState<ImportSettings | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const values = draft ?? rows.at(-1)?.settings ?? settings ?? defaults;
  function reset() { setEditing(null); setDescription(''); setQuantity(''); setPrice(''); setDraft(null); }
  async function saveRow(event: FormEvent) {
    event.preventDefault(); setError('');
    try {
      if (!description.trim() || !quantity.trim() || !price.trim()) throw new Error('Complete all item fields.');
      const row = { id: editing ?? crypto.randomUUID(), description: description.trim(), quantityMT: Number(quantity), usdPerMT: Number(price), settings: values };
      calculateImportPrice(row, values);
      setSaving(true); setRows(current => editing ? current.map(item => item.id === editing ? row : item) : [...current, row]);
      await confirmSave(); if (!editing) onCreated?.(row.id); reset();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save import price.'); }
    finally { setSaving(false); }
  }
  return <section className="mt-8 space-y-4" aria-label="Import Purchases">
    <h3 className="text-lg font-semibold text-navy">Import Purchases</h3>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <Card>
      <h4 className="text-lg font-semibold text-navy">Import RM prices</h4>
      <form onSubmit={saveRow} className="mt-3">
        <fieldset disabled={!access.writable || saving} className="grid items-end gap-4 sm:grid-cols-4">
        <p className="col-span-full text-sm text-gray-600">These settings apply to this entry. Leave optional charges blank when they do not apply.</p>
        {fields.map(([key, label]) => {
          const optional = key === 'iflPercent' || key === 'ledtUgxPerKg' || key === 'vatPercent';
          return <label key={key} className="text-sm">{label}<NumberInput required={!optional} min="0" step="any"
            value={values[key] == null || Number.isNaN(values[key]) ? '' : values[key]}
            onChange={e => setDraft({ ...values, [key]: e.target.value === '' ? optional ? null : NaN : Number(e.target.value) })}
            className={inputClass} /></label>;
        })}
        <label className="text-sm">Price per bag basis<select className={inputClass} value={values.bagPriceBasis}
          onChange={e => setDraft({ ...values, bagPriceBasis: e.target.value as ImportSettings['bagPriceBasis'] })}>
          <option value="landed">Final landed cost</option><option value="cfr">Original CFR price</option></select></label>
        <label className="text-sm">Item Description<input required className={inputClass} value={description} onChange={e => setDescription(e.target.value)} /></label>
        <label className="text-sm">Qty In MT<NumberInput required min="0" step="any" className={inputClass} value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
        <label className="text-sm">Price in USD/MT<NumberInput required min="0" step="any" className={inputClass} value={price} onChange={e => setPrice(e.target.value)} /></label>
        <button type="submit" className="rounded-card bg-navy px-4 py-2 text-sm text-white disabled:opacity-60">{saving ? 'Saving...' : editing ? 'Update import price' : 'Add import price'}</button>
      </fieldset>{editing && <button type="button" disabled={saving} onClick={reset} className="mt-3 text-sm text-blue">Cancel edit</button>}</form>
    </Card>
    <Card className="overflow-hidden p-0"><div className="overflow-x-auto"><table className="w-full min-w-[2100px] text-left text-sm">
      <thead className="bg-navy text-xs text-white"><tr>{['Item Description', 'Qty In MT', 'Price in USD/MT', 'CFR Price UGX/MT', 'CFR Price UGX/kg', 'IFL (UGX/kg)', 'Excise Duty (UGX/kg)', 'Transport / Haulage & clearing (UGX/kg)', 'Offloading (UGX/kg)', 'Added Charges (UGX/kg)', 'Total Landing Cost/MT (UGX)', 'Price/Bag in USD', 'Price/Bag in UGX', 'Price/Kg - NET VAT (UGX)', 'LEDT (UGX/kg)', 'VAT (UGX/kg)', 'Including VAT (UGX/kg)', 'Actions'].map(label => <th key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-gray-100">{rows.map(row => {
        let result: ReturnType<typeof calculateImportPrice> | null = null;
        const saved = row.settings ?? settings;
        try { if (saved) result = calculateImportPrice(row, saved); } catch { /* Invalid settings must not display misleading prices. */ }
        return <tr key={row.id}><td className="px-4 py-3 font-medium text-navy">{row.description}</td>{[row.quantityMT, row.usdPerMT, result?.cfrUgxMT, result?.cfrUgxKg, saved?.iflPercent == null ? undefined : result?.ifl, result?.excise, result?.transport, result?.offloading, result?.chargesKg, result?.landedMT, result?.bagUsd, result?.bagUgx, result?.netVatKg, saved?.ledtUgxPerKg == null ? undefined : result?.ledt, saved?.vatPercent == null ? undefined : result?.vatKg, result?.grossKg].map((value, index) => <td key={index} className="px-4 py-3 tabular-nums">{value === undefined ? '-' : format(value)}</td>)}<td className="px-4 py-3"><button type="button" disabled={!access.writable || saving} className="text-blue disabled:opacity-50" onClick={() => { setDraft(row.settings ?? settings ?? defaults); setEditing(row.id); setDescription(row.description); setQuantity(String(row.quantityMT)); setPrice(String(row.usdPerMT)); setError(''); }}>Edit</button></td></tr>;
      })}{!rows.length && <tr><td colSpan={18} className="px-4 py-6 text-center text-gray-500">{access.loaded ? 'No import prices added yet.' : 'Loading import prices...'}</td></tr>}</tbody>
    </table></div></Card>
    <details className="text-sm text-gray-600"><summary>Calculation formulas</summary><ul className="mt-2 list-disc space-y-1 pl-5">
      <li>CFR UGX/MT = USD/MT x Ex. Rate; CFR UGX/kg = CFR UGX/MT / 1,000.</li>
      <li>IFL/kg = CFR UGX/kg x IFL% / 100; Excise/kg = Excise USD/MT x Ex. Rate / 1,000.</li>
      <li>Transport/kg = Transport USD x Ex. Rate / Transport allocation weight (kg).</li>
      <li>Offloading/kg = (Qty MT x 1,000 / Bag weight x Offloading UGX/bag) / (Qty MT x 1,000).</li>
      <li>Added charges/kg = IFL + Excise + Transport + Offloading + LEDT.</li>
      <li>NET VAT/kg = CFR UGX/kg + Added charges/kg; Total Landing Cost/MT = NET VAT/kg x 1,000.</li>
      <li>Bag UGX = selected per-kg cost x Bag weight; Bag USD = Bag UGX / Ex. Rate.</li>
    </ul></details>
  </section>;
}
