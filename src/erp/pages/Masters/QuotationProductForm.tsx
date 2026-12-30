import { useRef, useState } from 'react';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { useInventory } from '@erp/context/InventoryContext';
import { api } from '@erp/lib/api';
import { inventoryError } from '@erp/lib/rawInventoryApi';
import type { QuotationProductEntry, QuotationVariant, WipVariant } from '@erp/lib/quotationProducts';
import { useUnits } from '@erp/lib/unitsApi';
import { newWipDetails, WipProductFields } from '../Stocks/WipProductFields';
import { FinishedProductsMaster } from './FinishedProductsMaster';

export function QuotationProductForm({ entry, onReturn }: {
  entry: QuotationProductEntry; onReturn: (product?: QuotationVariant) => void;
}) {
  const [kind, setKind] = useState<'wip' | 'finished'>();
  return <>
    {!kind && <section className="space-y-3 rounded-card border p-4">
      <h2 className="font-semibold">New quotation product</h2>
      <label>Product type<select className={ENTRY_INPUT} value="" onChange={event => {
        const value = event.target.value;
        if (value === 'wip' || value === 'finished') setKind(value);
      }}>
        <option value="">Select product type</option>
        <option value="wip">Work in Progress</option>
        <option value="finished">Finished Goods</option>
      </select></label>
      <button type="button" className="underline" onClick={() => onReturn()}>Return to quotation</button>
    </section>}
    {kind === 'wip' && <NewWipProduct entry={entry} onSaved={item => onReturn({ kind: 'wip', item })} onCancel={() => setKind(undefined)} />}
    {kind === 'finished' && <FinishedProductsMaster fromQuotation source={{ quotationId: entry.draft.id, quotationLineId: entry.lineId }} onReturn={item => item
      ? onReturn({ kind: 'finished', item }) : setKind(undefined)} />}
  </>;
}

function NewWipProduct({ entry, onSaved, onCancel }: {
  entry: QuotationProductEntry; onSaved: (item: WipVariant) => void; onCancel: () => void;
}) {
  const { finishedProducts } = useInventory();
  const { units, loading, error: unitError } = useUnits();
  const [draft, setDraft] = useState(() => ({ ...newWipDetails(), stage: 'Planned',
    customer: entry.draft.customer.name.slice(0, 200), unit: '' }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(crypto.randomUUID());
  const pending = useRef(false);
  return <form className="space-y-3 rounded-card border p-4" onSubmit={async event => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      const { data } = await api.post<WipVariant>('/quotation-wip-products/', {
        ...draft, quotationId: entry.draft.id, lineId: entry.lineId, requestId: requestId.current,
      });
      onSaved(data);
    } catch (cause) {
      setError(inventoryError(cause));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }}>
    <h2 className="font-semibold">New Work in Progress product</h2>
    <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
      <WipProductFields value={draft} onChange={setDraft} finishedProducts={finishedProducts} units={units} />
    </fieldset>
    {(error || unitError) && <p role="alert">{error || unitError}</p>}
    <div className="flex gap-3">
      <button className="rounded-card bg-navy px-4 py-2 text-white" disabled={saving || loading || !!unitError}>Save product and return</button>
      <button type="button" className="underline" disabled={saving} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
