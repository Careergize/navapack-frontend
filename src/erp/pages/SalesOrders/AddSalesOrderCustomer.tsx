import { useRef, useState, type FormEvent } from 'react';
import { useCommercial } from '@erp/context/CommercialContext';
import { customerError } from '@erp/lib/customersApi';
import { ENTRY_INPUT, type SearchOption } from '@erp/components/ui/SearchSelect';
import type { Customer } from '@erp/types';

export function AddSalesOrderCustomer({ initialName, initialType, existing, onSaved, onUseExisting, onCancel, onBusy }: {
  initialName: string; initialType: 'B2B' | 'B2C'; existing: SearchOption[];
  onSaved: (customer: Customer) => void; onUseExisting: (customer: SearchOption) => void;
  onCancel: () => void; onBusy: (busy: boolean) => void;
}) {
  const { createSavedCustomer, customersLoading } = useCommercial();
  const [draft, setDraft] = useState({ name: initialName, contactPerson: '', phone: '', email: '', billingAddress: '', deliveryAddress: '', tin: '', customerType: initialType });
  const [saving, setSaving] = useState(false), [error, setError] = useState('');
  const key = useRef(crypto.randomUUID()), locked = useRef(false);
  const matches = existing.filter(customer => customer.name.trim().toLowerCase() === draft.name.trim().toLowerCase());
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (locked.current || customersLoading || !draft.name.trim()) return;
    locked.current = true; setSaving(true); onBusy(true); setError('');
    try { onSaved(await createSavedCustomer(draft, key.current)); }
    catch (cause) { setError(customerError(cause)); }
    finally { locked.current = false; setSaving(false); onBusy(false); }
  };
  return <form onSubmit={submit} aria-label="Add new Sales Order customer" className="mt-5 space-y-4 rounded-card border border-gray-200 bg-gray-50 p-4">
    <div><h3 className="font-semibold text-navy">Add new customer</h3><p className="mt-1 text-sm text-gray-500">Save the customer to the customer master and select them for this Sales Order.</p></div>
    <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {([['name', 'Customer name', 'text'], ['contactPerson', 'Contact person', 'text'], ['phone', 'Telephone', 'tel'], ['email', 'Email', 'email'], ['tin', 'Customer TIN', 'text']] as const).map(([field, label, type]) => <label key={field} className="text-sm text-gray-600">{label}{field === 'name' ? ' *' : ''}<input autoFocus={field === 'name'} required={field === 'name'} type={type} value={draft[field]} onChange={event => setDraft(current => ({ ...current, [field]: event.target.value }))} className={ENTRY_INPUT} /></label>)}
      <label className="text-sm text-gray-600">Customer type<select value={draft.customerType} onChange={event => setDraft(current => ({ ...current, customerType: event.target.value as 'B2B' | 'B2C' }))} className={ENTRY_INPUT}><option>B2B</option><option>B2C</option></select></label>
      {([['billingAddress', 'Billing address'], ['deliveryAddress', 'Delivery address']] as const).map(([field, label]) => <label key={field} className="text-sm text-gray-600">{label}<textarea value={draft[field]} onChange={event => setDraft(current => ({ ...current, [field]: event.target.value }))} className={ENTRY_INPUT} /></label>)}
    </fieldset>
    {!!matches.length && <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><p>A customer with this name already exists. Check it before adding another record.</p>{matches.map(customer => <button key={customer.id} disabled={saving} type="button" onClick={() => onUseExisting(customer)} className="mr-3 mt-2 underline">Use {customer.name}</button>)}</div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={saving} onClick={onCancel} className="rounded-card border px-4 py-2 text-sm text-gray-600">Cancel</button><button type="submit" disabled={saving || customersLoading || !draft.name.trim()} className="rounded-card bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? 'Saving customer…' : 'Save & select customer'}</button></div>
  </form>;
}
