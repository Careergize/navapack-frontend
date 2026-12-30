import { NumberInput } from '@erp/components/ui/NumberInput';
import { useRef, useState } from 'react';
import { useInventory } from '@erp/context/InventoryContext';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import type { FinishedGood } from '@erp/lib/finishedGoodsData';
import { today } from '@erp/lib/salesOrders';
import { useUnits } from '@erp/lib/unitsApi';

const TEXT_FIELDS = [
  ['name', 'Item details', 250], ['size', 'Size', 100], ['brand', 'Brand', 100],
  ['packing_size', 'Packing size', 100], ['subgroup', 'Stock group', 200], ['customer', 'Customer', 200],
] as const;

const NUMBER_FIELDS = [
  ['average_weight', 'Average weight (kg per unit)'], ['total_kg', 'Reference total weight (kg)'],
  ['selling_price_ugx', 'Selling price per unit (UGX)'], ['selling_price_per_kg_ugx', 'Selling price per kg (UGX)'],
] as const;

export function FinishedProductsMaster({ fromQuotation, source, onReturn }: {
  fromQuotation: boolean;
  source?: { quotationId: string; quotationLineId: string };
  onReturn: (product?: FinishedGood) => void;
}) {
  const { finishedProducts, finishedCategories, finishedLoading, finishedError, canCreateFinishedItem, createFinishedItem } = useInventory();
  const { units, loading: unitsLoading, error: unitsError } = useUnits();
  const [adding, setAdding] = useState(fromQuotation);
  const [saved, setSaved] = useState<FinishedGood>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const requestId = useRef(crypto.randomUUID());

  return <section className="space-y-3 rounded-card border p-4">
    <h2 className="font-semibold">Finished products</h2>
    {finishedError && <p role="alert">{finishedError}</p>}
    {finishedLoading && <p role="status">Loading finished products?</p>}
    {adding && canCreateFinishedItem ? <form className="space-y-3" onSubmit={async event => {
      event.preventDefault();
      if (pending.current) return;
      const payload: Record<string, string> = { requestId: requestId.current, ...(source ?? { opening_date: today() }) };
      for (const [key, value] of new FormData(event.currentTarget)) {
        if (typeof value === 'string' && value.trim()) payload[key] = value.trim();
      }
      pending.current = true;
      setSaving(true);
      setError('');
      try {
        const product = await createFinishedItem(payload);
        requestId.current = crypto.randomUUID();
        if (fromQuotation) onReturn(product);
        else { setSaved(product); setAdding(false); }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to save the finished product.');
      } finally {
        pending.current = false;
        setSaving(false);
      }
    }}>
      <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
        {TEXT_FIELDS.map(([key, label, max]) => <label key={key}>{label}
          <input name={key} required={key === 'name'} maxLength={max} className={ENTRY_INPUT} />
        </label>)}
        <label>Category<select name="category" required className={ENTRY_INPUT} defaultValue="">
          <option value="">Select category</option>
          {Object.entries(finishedCategories).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Unit<select name="unit" required className={ENTRY_INPUT} defaultValue="">
          <option value="">Select unit</option>
          {units.map(unit => <option key={unit.id} value={unit.code}>{unit.name} ({unit.code})</option>)}
        </select></label>
        {NUMBER_FIELDS.filter(([key]) => !fromQuotation || !key.startsWith('selling_price')).map(([key, label]) => <label key={key}>{label}
          <NumberInput name={key} min={key === 'average_weight' ? "0.000001" : "0"} step="0.000001" className={ENTRY_INPUT} />
        </label>)}
      </fieldset>
      {unitsError && <p role="alert">{unitsError}</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-3">
        <button className="rounded-card bg-navy px-4 py-2 text-white" disabled={saving || unitsLoading || !!unitsError}>
          {saving ? 'Saving?' : fromQuotation ? 'Save product and return' : 'Save product'}
        </button>
        <button type="button" className="underline" disabled={saving} onClick={() => fromQuotation ? onReturn() : setAdding(false)}>Cancel</button>
      </div>
    </form> : <>
      {canCreateFinishedItem && <button type="button" className="rounded-card bg-navy px-4 py-2 text-white" onClick={() => { setSaved(undefined); setError(''); setAdding(true); }}>Add finished product</button>}
      {fromQuotation && <><p role="status">{finishedLoading ? 'Checking product creation access?' : 'Finished goods item creation permission is required.'}</p>
        <button type="button" onClick={() => onReturn()} className="underline">Return to quotation</button></>}
    </>}
    {saved && <p role="status">{saved.itemDetails} added to Finished Goods.</p>}
    {!fromQuotation && <details>
      <summary>Finished Goods catalog ({finishedProducts.length})</summary>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr>{['Item details', 'Category', 'Stock group', 'Customer', 'Size', 'Brand', 'Packing', 'Unit', ...NUMBER_FIELDS.map(([, label]) => label)].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead>
          <tbody>{finishedProducts.map(p => <tr key={p.id} className="border-t">
            {[p.itemDetails, finishedCategories[p.category] ?? p.category, p.subgroup, p.customer, p.size, p.brand, p.packingSize, p.unit,
              p.averageWeight, p.totalKg, p.sellingPriceUgx, p.sellingPricePerKgUgx].map((value, index) =>
              <td key={index} className="p-2">{typeof value === 'number' ? value.toLocaleString('en-UG', { maximumFractionDigits: 6 }) : value ?? '?'}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </details>}
  </section>;
}
