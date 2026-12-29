import { useRef, useState } from 'react';
import { useInventory } from '@erp/context/InventoryContext';
import type { FinishedGood } from '@erp/lib/finishedGoodsData';
import { ENTRY_INPUT } from './SearchSelect';

export function FinishedItemQuickCreate({ name, category, openingDate, onSaved, onCancel, onBusyChange }: {
  name: string; category: string; openingDate: string; onSaved: (item: FinishedGood) => void;
  onCancel: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const { createFinishedItem } = useInventory();
  const [draft, setDraft] = useState({ name, unit: 'kg', subgroup: '', size: '', brand: '', packing_size: '', customer: '' });
  const [saving, setSaving] = useState(false), [error, setError] = useState('');
  const pending = useRef(false), requestId = useRef(crypto.randomUUID());
  return <form className="space-y-3 p-4" onSubmit={async event => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    onBusyChange(true);
    setError('');
    try {
      onSaved(await createFinishedItem({ ...draft, category, opening_date: openingDate, requestId: requestId.current }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create the finished item.');
    } finally {
      pending.current = false;
      setSaving(false);
      onBusyChange(false);
    }
  }}>
    <h3 className="font-semibold text-navy">Add finished goods variant</h3>
    <p className="text-sm text-slate-600">The item starts at zero. The receipt is saved separately on the original form.</p>
    <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
      {([['name', 'Name', 250], ['unit', 'Stock unit', 30], ['subgroup', 'Subgroup', 200], ['size', 'Size', 100],
        ['brand', 'Brand', 100], ['packing_size', 'Packaging', 100], ['customer', 'Customer', 200]] as const).map(([key, label, max]) =>
        <label key={key}>{label}<input required={key === 'name' || key === 'unit'} maxLength={max} value={draft[key]} className={ENTRY_INPUT}
          onChange={event => setDraft(current => ({ ...current, [key]: event.target.value }))} /></label>)}
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex gap-3">
      <button className="rounded-md bg-navy px-3 py-2 text-white" disabled={saving}>{saving ? 'Saving…' : 'Save and return'}</button>
      <button type="button" className="rounded-md border px-3 py-2" disabled={saving} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
