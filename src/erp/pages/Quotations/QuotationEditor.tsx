import { NumberInput, parseNumericText } from '@erp/components/ui/NumberInput';
import { matchesProductName, quotationVariantFields, quotationVariantLabel, quotationVariantName, type QuotationProductEntry, type QuotationVariant, type WipVariant } from '@erp/lib/quotationProducts';
import { formatQuotationMoney } from '@erp/lib/quotationMoney';
import { roundMoney } from '@erp/lib/customCosting';
import { formatDisplayDate } from '../../lib/formatDisplayDate';
import { DateInput } from '../../../components/DateInput';
import { ConfirmationDialog } from '@erp/components/ui/ConfirmationDialog';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuotations } from '@erp/context/QuotationsContext';
import { useCommercial } from '@erp/context/CommercialContext';
import { useModels } from '@erp/context/ModelsContext';
import { useCosting } from '@erp/context/CostingContext';
import { useAuth } from '@erp/context/AuthContext';
import { api } from '@erp/lib/api';
import { useInventory } from '@erp/context/InventoryContext';
import { Card } from '@erp/components/ui/Card';
import { ENTRY_INPUT, SearchSelect } from '@erp/components/ui/SearchSelect';
import { ModelManager } from '@erp/pages/Masters/ModelManager';
import { quotationWithoutLevies, addDays, blankCustomer, blankQuotationLine, validateQuotation, matchesQuotationCost, quotedCostPrice, quotationTotals, QUOTATION_EDIT_ROLES, type Quotation, type QuotationLine, type QuotationTerms } from '@erp/lib/quotations';
import { useUnits } from '@erp/lib/unitsApi';
import { loadCustomerLedgers, linkLedgerCustomer, customerError, type CustomerLedgerChoices } from '@erp/lib/customersApi';
import type { Customer } from '@erp/types';
import { QUOTE_BUTTON } from './QuotationPrint';
function ProductVariantSearch({ line, products, onSelect }: {
  line: QuotationLine;
  products: QuotationVariant[];
  onSelect: (product: QuotationVariant) => void;
}) {
  const [query, setQuery] = useState<string>();
  const selectedId = line.wipId ?? line.productId;
  const selected = products.find(product => product.item.id === selectedId);
  return <div onBlur={() => setQuery(undefined)}>
    <span className="block">Product variant</span>
    <SearchSelect label="Product variant"
      value={query ?? (selected ? quotationVariantLabel(selected) : selectedId ? line.description : '')}
      options={products.map(product => ({
        id: product.item.id,
        name: quotationVariantName(product),
        detail: `${product.kind === 'wip' ? 'Work in Progress' : 'Finished Goods'} | ${quotationVariantLabel(product)}`,
      }))}
      matchesOption={(option, text) => matchesProductName(option.name, text)}
      onChange={setQuery}
      onSelect={option => {
        const product = products.find(item => item.item.id === option.id);
        if (product && product.item.id !== selectedId) onSelect(product);
        setQuery(undefined);
      }}
    />
  </div>;
}

function UnitPriceInput({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : '');
  useEffect(() => setText(Number.isFinite(value) ? String(value) : ''), [value]);
  return <NumberInput min="0" step="any" value={text} onChange={e => { setText(e.target.value); onChange(e.target.value === '' ? NaN : parseNumericText(e.target.value)); }} className={ENTRY_INPUT} />;
}

export function TermsFields({ terms, onChange }: { terms: QuotationTerms; onChange: (terms: QuotationTerms) => void }) {
  return <div className="grid gap-3 sm:grid-cols-2">{([['priceValidity', 'Price validity clause'], ['deliveryPeriod', 'Delivery terms'], ['paymentTerms', 'Payment terms'], ['disclaimer', 'Disclaimer'], ['revisionClause', 'Price revision clause'], ['additionalTerms', 'Additional terms'], ['remarks', 'Remarks']] as const).map(([key, label]) => <label key={key}>{label}<textarea value={terms[key] ?? ''} onChange={e => onChange({ ...terms, [key]: e.target.value })} className={ENTRY_INPUT} /></label>)}{([['advancePercent', 'Advance payment %'], ['creditDays', 'Credit days'], ['quantityTolerance', 'Commercial quantity tolerance +/- %']] as const).map(([key, label]) => <label key={key}>{label}<NumberInput min="0" max={key === 'creditDays' ? undefined : 100} step={key === 'creditDays' ? '1' : 'any'} value={terms[key] ?? ''} onChange={e => onChange({ ...terms, [key]: e.target.value === '' ? undefined : parseNumericText(e.target.value) })} className={ENTRY_INPUT} /></label>)}</div>;
}
export function QuotationEditor() {
  const { id = '' } = useParams(); const { quotations, edit, loading, loadError } = useQuotations(); const q = quotations.find(q => q.id === id); const { user } = useAuth();
  if (!q && loading) return <Card>Loading saved quotation…</Card>;
  if (!q && loadError) return <Card>{loadError}</Card>;
  if (!q) return <Card>Quotation not found.</Card>;
  if (q.status !== 'Draft' || !QUOTATION_EDIT_ROLES.includes(user?.role ?? '')) return <Card>This revision is read-only. <Link to={`/quotations/${id}`}>View / create an authorized revision</Link></Card>;
  return <Editor key={id} quotation={q} onSave={edit} />;
}
function Editor({ quotation, onSave }: { quotation: Quotation; onSave: (q: Quotation) => Promise<void> }) {
  const location = useLocation();
  const returned = location.state as QuotationProductEntry | null;
  const { user } = useAuth();
  const entry = returned?.ownerId === user?.id && returned?.draft?.id === quotation.id ? returned : null;
  const [draft, setDraft] = useState(() => {
    const source = quotationWithoutLevies(structuredClone(entry?.draft ?? quotation));
    const product = entry?.product;
    if (product) source.lines = source.lines.map(line => line.id === entry.lineId
      ? { ...line, ...quotationVariantFields(line, product, source.currency), type: product.kind === 'wip' ? 'custom' : 'stock' }
      : line);
    return source;
  }); const [error, setError] = useState(''); const [saved, setSaved] = useState(''); const [savePopup, setSavePopup] = useState(false);
  const { customers, prospects, company, termsTemplates, createSavedCustomer, customersLoading, customersError, reloadCustomers } = useCommercial(); const { models } = useModels(); const { submit } = useQuotations(); const { estimates } = useCosting(); const navigate = useNavigate();
  const { finishedProducts, finishedLoading, finishedError, reloadFinished } = useInventory();
  const [wipProducts, setWipProducts] = useState<WipVariant[]>(() => entry?.product?.kind === 'wip' ? [entry.product.item] : []);
  const [wipError, setWipError] = useState('');
  const [wipReload, setWipReload] = useState(0);
  useEffect(() => {
    if (!user || user.id.startsWith('demo-')) return;
    const controller = new AbortController();
    setWipError('');
    void api.get<WipVariant[]>('/quotation-wip-products/', { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setWipProducts(data); })
      .catch(error => { if (!controller.signal.aborted) setWipError(customerError(error)); });
    return () => controller.abort();
  }, [user?.id, wipReload]);
  const finishedVariants = finishedProducts.map(item => ({ kind: 'finished', item } as const));
  const commercialVariants = [...finishedVariants, ...wipProducts.map(item => ({ kind: 'wip', item } as const))];
  useEffect(() => {
    if (entry) navigate(location.pathname, { replace: true, state: null });
  }, [entry, location.pathname, navigate]);
  const { units, loading: unitsLoading, error: unitsError, reload: reloadUnits } = useUnits();
  useEffect(() => { if (draft.customer.customerType === 'B2C' && draft.lines.some(l => l.led || l.ledSnapshot)) setDraft(q => ({ ...q, lines: q.lines.map(l => ({ ...l, led: undefined, ledSnapshot: undefined })) })); }, [draft.customer.customerType, draft.taxRate, draft.taxMode, draft.lines]);
  const updateLine = (id: string, change: Partial<QuotationLine>, resetCost = false) => setDraft(q => ({ ...q, lines: q.lines.map(l => l.id === id ? { ...l, ...(change.unit !== undefined ? { unitId: undefined } : {}), ...change, ...(resetCost ? { led: undefined, ledSnapshot: undefined, estimateId: undefined, estimateRevision: undefined, manualPriceOverride: change.type ? false : l.manualPriceOverride, unitPrice: change.unitPrice ?? (l.estimateId && !l.manualPriceOverride ? 0 : l.unitPrice) } : {}) } : l) }));
  const [newCustomer, setNewCustomer] = useState(entry?.newCustomer ?? false), [saving, setSaving] = useState(false);
  const [customerKey, setCustomerKey] = useState(() => entry?.customerKey ?? crypto.randomUUID());
  const [ledgerChoices,setLedgerChoices]=useState<CustomerLedgerChoices>({ledgers:[],canLink:false});
  const [ledgerError,setLedgerError]=useState(''),[ledgerLoading,setLedgerLoading]=useState(false),[ledgerRevision,setLedgerRevision]=useState(0),[selectedLedger,setSelectedLedger]=useState(entry?.selectedLedger ?? '');
  const ledgerKeys=useRef(new Map<number,string>());
  useEffect(()=>{void reloadCustomers();},[reloadCustomers]);
  useEffect(()=>{
    if(!user||user.id.startsWith('demo-'))return;
    let active=true;setLedgerLoading(true);setLedgerError('');
    void loadCustomerLedgers().then(data=>{if(active)setLedgerChoices(data);}).catch(cause=>{if(active)setLedgerError(customerError(cause));}).finally(()=>{if(active)setLedgerLoading(false);});
    return()=>{active=false;};
  },[user?.id,ledgerRevision]);
  const refreshParties=()=>{void reloadCustomers();setLedgerRevision(n=>n+1);};
  const useLedgerCustomer=async()=>{
    const party=Number(selectedLedger);if(!party||!ledgerChoices.canLink)return;
    setSaving(true);setError('');
    try{
      const key=ledgerKeys.current.get(party)??crypto.randomUUID();ledgerKeys.current.set(party,key);
      const customer=await linkLedgerCustomer(party,key,draft.customer.customerType);
      setDraft(q=>({...q,customer:attachCustomer(customer)}));setSelectedLedger('');setNewCustomer(false);
      setSaved(`Customer ledger linked: ${customer.name}. This quotation uses that exact customer record.`);
      refreshParties();
    }catch(cause){setError(customerError(cause));}finally{setSaving(false);}
  };

  const attachCustomer = (customer: Customer) => ({ customerId: customer.id, name: customer.name, contactPerson: customer.contactPerson, telephone: customer.phone, email: customer.email ?? '', billingAddress: customer.billingAddress ?? '', deliveryAddress: customer.deliveryAddress ?? '', tin: customer.tin ?? '', customerType: customer.customerType ?? 'B2B' as const });
  const saveNewCustomer = async () => {
    const c = draft.customer;
    const customer = await createSavedCustomer({ name: c.name, contactPerson: c.contactPerson, phone: c.telephone, email: c.email, billingAddress: c.billingAddress, deliveryAddress: c.deliveryAddress, tin: c.tin, customerType: c.customerType }, customerKey);
    const next = { ...draft, customer: attachCustomer(customer) };
    setDraft(next); setNewCustomer(false);
    return next;
  };
  const save = async (e?: FormEvent) => {
    e?.preventDefault(); if (saving) return false;
    if(selectedLedger){setError('Link the selected Finance ledger or select a saved customer before saving the quotation.');return false;}
    setSaving(true); setError(''); setSaved('');
    try {
      const missingVariant = draft.lines.some(line => line.type === 'custom' && !line.productId && !line.wipId
        && !quotation.lines.some(savedLine => savedLine.id === line.id && savedLine.type === 'custom' && !savedLine.productId && !savedLine.wipId));
      if (missingVariant) throw new Error('Select a Work in Progress or Finished Goods variant for each new custom line.');
      validateQuotation(draft, false);
      const needsCustomerSave = newCustomer || (!draft.customer.customerId && !draft.customer.prospectId && !!draft.customer.name.trim());
      const next = needsCustomerSave ? await saveNewCustomer() : draft;
      await onSave(next);
      setSaved(user?.id.startsWith('demo-') ? 'A real backend account is required to save drafts.' : needsCustomerSave ? 'Customer and quotation draft saved to the database.' : 'Quotation draft saved to the database.');
      if (e) {
        try {
          await submit(next.id);
          navigate(`/quotations/${next.id}?submitted=1`);
        } catch (submissionError) {
          setError(`Draft saved, but not submitted for approval: ${customerError(submissionError)}`);
          setSavePopup(true);
          return false;
        }
      } else setSavePopup(true);
      return true;
    } catch(e) { setError(axios.isAxiosError(e) ? e.response ? e.response.data?.detail ?? JSON.stringify(e.response.data) : 'Quotation was not saved. Check the backend connection and retry.' : customerError(e)); return false; } finally { setSaving(false); }
  };
  const saveCustomerOnly = async () => {
    setSaving(true); setError(''); setSaved('');
    try { await saveNewCustomer(); setSaved('Customer saved to the database and selected for this quotation.'); }
    catch(e) { setError(customerError(e)); } finally { setSaving(false); }
  };
  let totals; try { totals = quotationTotals(draft); } catch { /* Incomplete field values are explained on save. */ }
  const selectParty = (value: string) => { if(value.startsWith('ledger:')){setSelectedLedger(value.slice(7));setNewCustomer(false);setDraft(q=>({...q,customer:blankCustomer()}));return;}setSelectedLedger(''); const kind = value.startsWith('prospect:') ? 'prospect' : 'customer'; const id = value.slice(value.indexOf(':') + 1); const party = (kind === 'prospect' ? prospects : customers).find(p => p.id === id); if (!party) { setDraft({ ...draft, customer: blankCustomer() }); return; } setNewCustomer(false); setDraft({ ...draft, customer: { customerId: kind === 'customer' ? party.id : undefined, prospectId: kind === 'prospect' ? party.id : party.prospectId, name: party.name, contactPerson: party.contactPerson, telephone: party.phone, email: party.email ?? '', billingAddress: party.billingAddress ?? '', deliveryAddress: party.deliveryAddress ?? '', tin: party.tin ?? '', customerType: party.customerType ?? 'B2B' } }); };
  return <div className="space-y-5"><Link to={`/quotations/${draft.id}`} className="underline">Quotation detail</Link><h1 className="text-2xl font-semibold text-navy">Edit {draft.number} · Revision {draft.revision}</h1><p className="text-xs text-gray-500">Save Quotation saves your completed quotation and sends it for manager approval. Use Save Draft to finish it later. Stock and Job Cards are unchanged. Quotation validity is editable.</p><form onSubmit={e => void save(e)} className="space-y-5"><fieldset disabled={saving} className="space-y-5">
    <Card className="space-y-3"><h2 className="font-semibold">Document details</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><label>Quotation number<input readOnly={user?.role !== 'admin'} value={draft.number} onChange={e => setDraft({ ...draft, number: e.target.value })} className={ENTRY_INPUT} /></label><label>Quotation date<DateInput required value={draft.date} onValueChange={dateValue => { try { setDraft({ ...draft, date: dateValue, validUntil: addDays(dateValue, draft.validityDays) }); } catch { setDraft({ ...draft, date: dateValue }); } }} className={ENTRY_INPUT} /></label><label>Validity (days)<NumberInput required min="0" max="3650" value={draft.validityDays} onChange={e => { const days = parseNumericText(e.target.value); try { setDraft({ ...draft, validityDays: days, validUntil: addDays(draft.date, days) }); } catch { setDraft({ ...draft, validityDays: days }); } }} className={ENTRY_INPUT} /></label><label>Valid until<input readOnly value={formatDisplayDate(draft.validUntil)} className={ENTRY_INPUT} /></label><label>Currency<input readOnly value={draft.currency} className={ENTRY_INPUT} /></label><label>Sales representative *<input required value={draft.salesRepresentative} onChange={e => setDraft({ ...draft, salesRepresentative: e.target.value })} className={ENTRY_INPUT} /></label></div></Card>
    <Card className="space-y-3"><h2 className="font-semibold">Customer / prospect</h2>{ledgerLoading&&<p role="status">Loading Finance customer ledgers…</p>}{ledgerError&&<p role="alert" className="text-amber-800">Finance ledger choices could not load: {ledgerError}. Saved customers can still be selected.</p>}
      <div className="flex flex-wrap gap-2 max-w-full"><button type="button" className={QUOTE_BUTTON} onClick={() => { setSelectedLedger(''); setNewCustomer(true); setCustomerKey(crypto.randomUUID()); setDraft({ ...draft, customer: blankCustomer() }); setSaved(''); }}>Add New Customer</button><button type="button" disabled={customersLoading||ledgerLoading} className={QUOTE_BUTTON} onClick={refreshParties}>Refresh Customers &amp; Ledgers</button></div>
      {customersLoading && <p role="status">Loading saved customers…</p>}{customersError && <p role="alert" className="text-red-700">{customersError}</p>}
      {newCustomer && <p className="rounded bg-blue-50 p-3 text-sm">Enter the new customer below. Saving the customer or quotation will add this customer to the customer master for future quotations.</p>}<label>Existing party<select disabled={customersLoading||ledgerLoading} value={selectedLedger?`ledger:${selectedLedger}`:draft.customer.customerId ? `customer:${draft.customer.customerId}` : draft.customer.prospectId ? `prospect:${draft.customer.prospectId}` : ''} onChange={e => selectParty(e.target.value)} className={ENTRY_INPUT}><option value="">Select customer or prospect</option><optgroup label="Customers">{customers.map(c => <option key={c.id} value={`customer:${c.id}`}>{c.name}</option>)}</optgroup><optgroup label="Finance-only customer ledgers">{ledgerChoices.ledgers.map(l=><option key={l.id} value={`ledger:${l.id}`}>{l.name} · Ledger P-{l.id}</option>)}</optgroup><optgroup label="Prospects">{prospects.map(p => <option key={p.id} value={`prospect:${p.id}`}>{p.name}</option>)}</optgroup></select></label>{selectedLedger&&<div className="rounded border bg-blue-50 p-3 text-sm"><p>This customer ledger needs an ERP customer link before quotation approval. Linking preserves its existing transactions.</p>{ledgerChoices.canLink?<button type="button" className={QUOTE_BUTTON} onClick={()=>void useLedgerCustomer()}>Link ledger &amp; select customer</button>:<p>Ask Admin or Accounts to link this ledger in Finance → Masters → Ledgers, then refresh the list.</p>}</div>}<div className="grid gap-3 sm:grid-cols-2">{([['name', 'Customer name'], ['contactPerson', 'Contact person'], ['telephone', 'Telephone'], ['email', 'Email'], ['tin', 'Customer TIN'], ['billingAddress', 'Billing address'], ['deliveryAddress', 'Delivery address']] as const).map(([key, label]) => <label key={key}>{label}<input type={key === 'email' ? 'email' : key === 'telephone' ? 'tel' : 'text'} value={draft.customer[key]} onChange={e => setDraft({ ...draft, customer: { ...draft.customer, [key]: e.target.value } })} className={ENTRY_INPUT} /></label>)}<label>Customer type<select value={draft.customer.customerType} onChange={e => setDraft({ ...draft, customer: { ...draft.customer, customerType: e.target.value as 'B2B' | 'B2C' } })} className={ENTRY_INPUT}><option>B2B</option><option>B2C</option></select></label></div>{newCustomer && <button type="button" disabled={customersLoading || !draft.customer.name.trim()} className={QUOTE_BUTTON} onClick={() => void saveCustomerOnly()}>Save New Customer</button>}
      {newCustomer && customers.some(c => c.name.trim().toLowerCase() === draft.customer.name.trim().toLowerCase()) && <p className="text-sm text-amber-700">A customer with this name already exists. Check the existing customer list before creating another record.</p>}
      <Link to="/quotations/settings" className="underline">Prospects / company / terms settings</Link><p className="text-xs">Use Add New Customer to save a new master record. Contact edits for an existing customer apply to this quotation only.</p></Card>
    <Card className="space-y-4"><h2 className="font-semibold">Commercial items</h2>
    {finishedLoading && <p role="status">Loading Finished Goods?</p>}
    {finishedError && <p role="alert">{finishedError} <button type="button" className="underline" onClick={() => void reloadFinished()}>Retry</button></p>}<div className="flex flex-wrap gap-3 text-sm max-w-full"><button type="button" disabled={unitsLoading} onClick={reloadUnits} className={QUOTE_BUTTON}>Refresh Units</button><Link to="/masters?section=units" className="underline">Manage Units</Link></div>{unitsLoading && <p role="status">Loading unit master…</p>}{unitsError && <p role="alert" className="text-red-700">{unitsError}</p>}{draft.lines.map((l, index) => <section key={l.id} className="space-y-3 rounded-card border p-4"><h3 className="font-medium">Item {index + 1}</h3><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><label>Item source<select value={l.type} onChange={e => updateLine(l.id, { type: e.target.value as QuotationLine['type'], productId: undefined, wipId: undefined, modelId: undefined, modelRevision: undefined, unit: '', unitPrice: 0, description: '' }, true)} className={ENTRY_INPUT}><option value="stock">Existing Product</option><option value="custom">Customized Product</option></select></label><div className="space-y-2">
        <ProductVariantSearch line={l} products={l.type === 'stock' ? finishedVariants : commercialVariants} onSelect={product => updateLine(l.id, quotationVariantFields(l, product, draft.currency))} />
        {l.type === 'custom' && <button type="button" className={QUOTE_BUTTON} disabled={user?.id.startsWith('demo-')}
          onClick={() => navigate('/masters?section=items&create=finished-product', {
            state: { ownerId: user?.id ?? '', draft, lineId: l.id, newCustomer, selectedLedger, customerKey } satisfies QuotationProductEntry,
          })}>Add New Custom Product</button>}
        {l.type === 'custom' && wipError && <p role="alert">Work in Progress: {wipError} <button type="button" className="underline" onClick={() => setWipReload(value => value + 1)}>Retry</button></p>}
      </div></div><div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4"><label>Quantity<NumberInput min="0.000001" step="any" value={l.quantity} onChange={e => updateLine(l.id, { quantity: parseNumericText(e.target.value) }, l.type === 'custom')} className={ENTRY_INPUT} /></label><label>Unit<select required disabled={unitsLoading} value={l.unit} onChange={e => { const unit = units.find(u => u.code === e.target.value); updateLine(l.id, { unit: unit?.code ?? '', unitId: unit?.id }, l.type === 'custom'); }} className={ENTRY_INPUT}><option value="">Select unit</option>{l.unit && !units.some(u => u.code === l.unit) && <option value={l.unit} disabled>{l.unit} (not in active unit master)</option>}{units.map(u => <option key={u.id} value={u.code} disabled={l.wipId ? u.code !== l.unit : l.type === 'stock' && u.code !== finishedProducts.find(p => p.id === l.productId)?.unit}>{u.code} - {u.name}</option>)}</select>{l.type === 'stock' && <span className="text-xs">The stock variant defines its unit.</span>}</label><label>Unit price<UnitPriceInput value={l.unitPrice} onChange={price => updateLine(l.id, { unitPrice: price, manualPriceOverride: l.type === 'custom' })} /></label><div className="text-sm"><p id={`line-total-label-${l.id}`} className="mb-1">Line total ({draft.currency})</p><output aria-labelledby={`line-total-label-${l.id}`} aria-live="polite" className="block rounded-card border border-gray-200 bg-gray-50 px-3 py-2 text-right font-semibold tabular-nums text-navy">{Number.isFinite(l.quantity * l.unitPrice) ? formatQuotationMoney(roundMoney(l.quantity * l.unitPrice), draft.currency) : 'Incomplete'}</output></div></div><label className="block">Particulars / multiline description<textarea value={l.description} onChange={e => updateLine(l.id, { description: e.target.value })} className={ENTRY_INPUT} /></label><label className="block">Specifications<textarea value={l.specifications} onChange={e => updateLine(l.id, { specifications: e.target.value }, l.type === 'custom')} className={ENTRY_INPUT} /></label>
      {l.type === 'custom' && <details className="space-y-3"><summary>Production model and approved costing</summary>
      <label>Model revision<select value={`${l.modelId ?? ''}:${l.modelRevision ?? ''}`} onChange={e => {
        const model = models.find(m => `${m.id}:${m.revision}` === e.target.value);
        updateLine(l.id, { modelId: model?.id, modelRevision: model?.revision }, true);
      }} className={ENTRY_INPUT}><option value=":">Select current model revision</option>{models.map(model =>
        <option key={model.id} value={`${model.id}:${model.revision}`}>{model.name} ? {model.revision}</option>)}
      </select></label><p className="text-xs">Link a production model before Sales Order conversion.</p><button type="button" className={QUOTE_BUTTON} disabled={!l.modelId || !draft.customer.name.trim()} onClick={async () => { if (await save()) navigate(`/costing?quotationId=${draft.id}&quotationLineId=${l.id}`); }}>Save & Open Existing Custom Costing</button><label>Apply approved costing revision<select value="" className={ENTRY_INPUT} onChange={e => { const estimate = estimates.find(row => row.id === e.target.value); if (!estimate) return; try { updateLine(l.id, { estimateId: estimate.id, estimateRevision: estimate.revision, led: undefined, ledSnapshot: undefined, unitPrice: quotedCostPrice(estimate, draft), manualPriceOverride: false }); setError(''); } catch(e) { setError(e instanceof Error ? e.message : 'Unable to apply price.'); } }}><option value="">Select approved revision</option>{estimates.filter(e => e.status === 'Approved' && matchesQuotationCost(e, draft, l)).map(e => <option key={e.id} value={e.id}>{e.number} · Revision {e.revision} · {e.input.currency}</option>)}</select></label></details>}<button type="button" className={QUOTE_BUTTON} onClick={() => setDraft({ ...draft, lines: draft.lines.filter(row => row.id !== l.id) })}>Remove draft item</button></section>)}<button type="button" className={QUOTE_BUTTON} onClick={() => setDraft({ ...draft, lines: [...draft.lines, blankQuotationLine()] })}>Add product</button></Card>
    <Card className="space-y-3"><h2 className="font-semibold">Terms & Conditions</h2><label>Use an optional terms template<select value="" className={ENTRY_INPUT} onChange={e => { const t = termsTemplates.find(t => t.name === e.target.value); if (t) setDraft({ ...draft, terms: structuredClone(t) }); }}><option value="">Keep document terms</option>{termsTemplates.map(t => <option key={t.name}>{t.name}</option>)}</select></label><TermsFields terms={draft.terms} onChange={terms => setDraft({ ...draft, terms })} /><label>Discount<NumberInput min="0" step="0.01" value={draft.discount} onChange={e => setDraft({ ...draft, discount: parseNumericText(e.target.value) })} className={ENTRY_INPUT} /></label>{totals && <p>Subtotal {totals.subtotalBeforeTax.toFixed(2)} · Discount {totals.discountBeforeTax.toFixed(2)} · Total {totals.total.toFixed(2)} {draft.currency}</p>}</Card>
    <Card><p>Company snapshot: {draft.company.tradingName} · {draft.company.legalName}</p><button type="button" className={QUOTE_BUTTON} onClick={() => setDraft({ ...draft, company: structuredClone(company) })}>Use current company settings in this draft</button></Card><div className="flex gap-3 flex-wrap max-w-full"><button disabled={customersLoading || saving || !!selectedLedger} className={QUOTE_BUTTON}>{saving ? 'Saving…' : 'Save Quotation — Pending Approval'}</button><button type="button" disabled={customersLoading || saving || !!selectedLedger} className={QUOTE_BUTTON} onClick={() => void save()}>Save Draft</button><Link to={`/quotations/${draft.id}`} className={QUOTE_BUTTON}>Return to detail</Link></div>{error && <p role="alert" className="text-red-700">{error}</p>}{savePopup && <ConfirmationDialog title="Quotation draft saved" onClose={() => setSavePopup(false)}><p>{saved}</p><p><strong>Status: Draft — not yet submitted for approval.</strong></p><p>Return to detail and click Submit to Manager when the quotation is ready. After submission, it will be waiting for manager approval.</p></ConfirmationDialog>}{saved && <p role="status">{saved}</p>}
  </fieldset></form><details><summary>Create / revise a shared product model</summary><ModelManager /></details></div>;
}
