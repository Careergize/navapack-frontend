import { useRef, useState } from 'react';
import { useInventory } from '@erp/context/InventoryContext';
import { RAW_CATEGORY_LABEL, type RawCategory, type RawMaterial } from '@erp/lib/rawMaterialData';
import { useUnits } from '@erp/lib/unitsApi';
import { ENTRY_INPUT } from './SearchSelect';

export function RawMaterialQuickCreate({ initialName = '', initialCategory = 'virgin', openingDate, onSaved, onCancel, onBusyChange }: {
  initialName?: string; initialCategory?: RawCategory; openingDate: string;
  onSaved: (material: RawMaterial) => void; onCancel: () => void; onBusyChange?: (busy: boolean) => void;
}) {
  const { createRawMaterial } = useInventory();
  const { units } = useUnits();
  const [name, setName] = useState(initialName);
  const [family, setFamily] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const [unit, setUnit] = useState('kg');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const requestId = useRef(crypto.randomUUID());
  return <form className="space-y-3 p-4" onSubmit={async event => {
    event.preventDefault();
    event.stopPropagation();
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    onBusyChange?.(true);
    setError('');
    try {
      const material = await createRawMaterial({ name, family, category, unit, opening_date: openingDate, requestId: requestId.current });
      onSaved(material);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create the raw material.');
    } finally {
      pending.current = false;
      setSaving(false);
      onBusyChange?.(false);
    }
  }}>
    <h3 className="font-semibold text-navy">Add raw material</h3>
    <p className="text-sm text-slate-600">The new material starts at zero. Save the original form to record its receipt or purchase.</p>
    <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
      <label>Name<input required maxLength={250} value={name} onChange={event => setName(event.target.value)} className={ENTRY_INPUT} /></label>
      <label>Family / Grade<input required maxLength={200} value={family} onChange={event => setFamily(event.target.value)} className={ENTRY_INPUT} /></label>
      <label>Category<select value={category} onChange={event => setCategory(event.target.value as RawCategory)} className={ENTRY_INPUT}>
        {Object.entries(RAW_CATEGORY_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Stock unit<select value={unit} onChange={event => setUnit(event.target.value)} className={ENTRY_INPUT}>
        {[...new Set(['kg', ...units.map(option => option.code)])].map(value => <option key={value}>{value}</option>)}
      </select></label>
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex gap-3">
      <button className="rounded-md bg-navy px-3 py-2 text-white" disabled={saving}>{saving ? 'Saving…' : 'Save and return'}</button>
      <button type="button" className="rounded-md border px-3 py-2" disabled={saving} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
