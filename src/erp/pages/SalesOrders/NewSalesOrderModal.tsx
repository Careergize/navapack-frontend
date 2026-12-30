import { NumberInput, parseNumericText } from '@erp/components/ui/NumberInput';
import { calculateConfiguredLED } from '@erp/lib/led';
import { AddSalesOrderCustomer } from './AddSalesOrderCustomer';
import { DateInput } from '../../../components/DateInput';
import { useCommercial } from '@erp/context/CommercialContext';
import { RoutingFields, newRoutingStage } from '@erp/pages/JobCards/RoutingFields';
import { workflowRequest } from '@erp/lib/productionWorkflowApi';
import type { SearchOption } from '@erp/components/ui/SearchSelect';
import { LEDFields } from '@erp/components/LEDFields';
import { calculateCommercialTotals } from '@erp/lib/commercialPricing';
import { useNavigate } from 'react-router-dom';
import { ModelManager } from '@erp/pages/Masters/ModelManager';
import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { findFinishedGood, finishedBalance, finishedGoodLabel } from '@erp/lib/finishedGoodsData';
import { reserved } from '@erp/lib/fulfillment';
import { useInventory } from '@erp/context/InventoryContext';
import { lineTotal, orderSummary, today, validateOrder, type SalesOrderDraft } from '@erp/lib/salesOrders';
import { useSalesOrders } from '@erp/context/SalesOrdersContext';
import { ENTRY_INPUT, SearchSelect } from '@erp/components/ui/SearchSelect';
import type { Model, SalesOrderItem } from '@erp/types';

const newItem = (): SalesOrderItem => ({ id: crypto.randomUUID(), itemName: '', quantity: NaN, unit: '', unitPrice: NaN, totalPrice: 0 });
const untouched = (item: SalesOrderItem) => !item.itemName && !item.itemId && !item.unit && Number.isNaN(item.quantity) && Number.isNaN(item.unitPrice);
const money = (value: number) => `${(Number.isFinite(value) ? value : 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function NewSalesOrderModal({ onClose, onCreated }: { onClose: () => void; onCreated: (number: string) => void }) {
  const navigate = useNavigate();
  const { company } = useCommercial();
  const [options, setOptions] = useState<{ customers: SearchOption[]; staff: SearchOption[]; models: Model[] }>({ customers: [], staff: [], models: [] });
  const [optionsLoading, setOptionsLoading] = useState(true), [optionsError, setOptionsError] = useState('');
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  useEffect(() => {
    let active = true; setOptionsLoading(true); setOptionsError('');
    workflowRequest<typeof options>('order-options/').then(data => { if (active) setOptions(data); }).catch(e => { if (active) { setOptions({ customers: [], staff: [], models: [] }); setOptionsError(e.message); } }).finally(() => { if (active) setOptionsLoading(false); });
    return () => { active = false; };
  }, [optionsAttempt]);
  const { customers, staff, models } = options;
  const [showModels, setShowModels] = useState(false);
  const [addingCustomer, setAddingCustomer] = useState(false), [customerSaving, setCustomerSaving] = useState(false);
  const [customerNotice, setCustomerNotice] = useState('');
  const { createSharedSalesOrder } = useSalesOrders();
  const { finishedMovements, ledger, finishedProducts: FINISHED_GOODS, finishedCategories, finishedLoading, finishedError, reloadFinished } = useInventory();
  const getAvailableStock = (itemId: string | undefined, name: string, unit: string) => {
    const product = findFinishedGood(itemId, name, unit);
    return product && product.unit === unit ? (finishedBalance(product, finishedMovements).currentStock === null ? undefined : finishedBalance(product, finishedMovements).currentStock! - reserved(ledger, product.id)) : undefined;
  };
  const [draft, setDraft] = useState<SalesOrderDraft>(() => ({ customerName: '', date: today(), marketingPersonName: '', customerType: '', requisitionOrder: '', items: [newItem()], creationKey: crypto.randomUUID(), allocateJobCard: false, currency: company.currency, taxRate: 18 }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const locked = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = () => { if (customerSaving) return; if (addingCustomer) { setAddingCustomer(false); requestAnimationFrame(() => focus('order-customer')); } else onClose(); };
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector<HTMLInputElement>('#order-customer')?.focus();
    const keydown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') { event.preventDefault(); close.current(); }
      if (event.key === 'Tab') {
        const elements = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not([readonly]), select, textarea') ?? []).filter(element => element.getClientRects().length > 0 && !element.hasAttribute('disabled'));
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, []);
  const focus = (id: string) => dialog.current?.querySelector<HTMLElement>(`[id="${id}"]`)?.focus();
  const advance = (event: KeyboardEvent, id: string) => { if (event.key === 'Enter') { event.preventDefault(); focus(id); } };
  const updateItem = (id: string, change: Partial<SalesOrderItem>) => setDraft(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...change } : item) }));
  const addItem = () => {
    const item = newItem();
    setDraft(current => ({ ...current, items: [...current.items, item] }));
    requestAnimationFrame(() => focus(`item-${item.id}`));
  };
  const nextItem = (index: number) => {
    if (draft.items[index + 1]) focus(`item-${draft.items[index + 1].id}`);
    else if (!untouched(draft.items[index])) addItem();
  };
  const [existingEntry, setExistingEntry] = useState<Record<string, boolean>>({});
  const manufacturingStockError = (item: SalesOrderItem) => {
    if (item.fulfillmentSource !== 'manufacturing' || !item.itemId) return '';
    const available = getAvailableStock(item.itemId, item.itemName, item.unit);
    return available === 0 ? '' : available === undefined ? 'Stock is not recorded. Confirm a zero available balance before creating a Job Card for this existing item.' : 'Existing items can be manufactured only when available stock is zero. Use existing stock for this item.';
  };
  const effective = { ...draft, commercialPricing: { taxMode: draft.commercialPricing?.taxMode ?? 'exclusive', discount: draft.commercialPricing?.discount ?? 0, roundingPolicy: draft.commercialPricing?.roundingPolicy ?? 'Round to 2 decimals.' }, items: draft.items.filter(item => !untouched(item)) };
  const liveErrors = attempted ? validateOrder(effective) : {};
  const errorFor = (item: SalesOrderItem, field: string) => liveErrors[`${effective.items.findIndex(value => value.id === item.id)}.${field}`];
  const summary = orderSummary(effective.items);
  const incompleteLED=effective.items.some(i=>i.led?.applies&&!i.ledSnapshot)||Object.keys(validateOrder(effective)).some(k=>k.endsWith('.led'));
  let commercialTotals:ReturnType<typeof calculateCommercialTotals>|undefined;let totalWithLED:number|undefined;try{commercialTotals=calculateCommercialTotals(effective.items,effective.commercialPricing.discount,effective.taxRate??0,effective.commercialPricing.taxMode);totalWithLED=commercialTotals.total;}catch{/* Existing form validation handles incomplete items. */}
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (addingCustomer || customerSaving || locked.current || optionsLoading || finishedLoading || optionsError || finishedError) return;
    setAttempted(true);
    if (Object.keys(validateOrder(effective)).length || effective.items.some(item => manufacturingStockError(item))) return;
    locked.current = true; setSubmitting(true);
    try { const order = await createSharedSalesOrder({ ...effective, allocateJobCard: false }); onCreated(order.orderNumber); navigate(`/sales-orders/${order.id}`); }
    catch (error) { setErrors({ form: error instanceof Error ? error.message : 'Unable to create order.' }); locked.current = false; setSubmitting(false); }
  };
  const items = FINISHED_GOODS.map(item => { const available = getAvailableStock(item.id, finishedGoodLabel(item), item.unit); return { id: item.id, name: finishedGoodLabel(item), detail: `${finishedCategories[item.category] ?? item.category} · Source row ${item.sourceRow} · ${available === undefined ? 'Stock not recorded' : `Available: ${available.toLocaleString('en-IN')} ${item.unit}`}` }; });
  const error = (text?: string) => text && <p role="alert" className="mt-1 text-xs text-red-600">{text}</p>;
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/30 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="new-order-title">
    <div ref={dialog} className="max-h-[95vh] w-full max-w-6xl overflow-y-auto rounded-card bg-white p-4 shadow-xl sm:p-6">
      <div className="flex items-center justify-between"><div><h2 id="new-order-title" className="text-lg font-semibold text-navy">New Sales Order</h2><p className="mt-1 text-xs text-gray-500">Create an order without a quotation. Save it for Project Manager, Production Manager or Admin approval.</p></div><button data-button-icon type="button" disabled={customerSaving} onClick={onClose} aria-label="Close" className="rounded-full p-1 text-gray-400 hover:bg-gray-100"><X size={18} /></button></div>
      {showModels && <div className="mt-4"><ModelManager onSaved={() => { setShowModels(false); setOptionsAttempt(value => value + 1); }} /><button type="button" onClick={() => setShowModels(false)}>Close model editor</button></div>}
      {optionsLoading && <p role="status" className="mt-3 text-sm">Loading customers, staff and product models…</p>}
      {optionsError && <div role="alert" className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{optionsError} <button type="button" className="underline" onClick={() => setOptionsAttempt(value => value + 1)}>Retry options</button></div>}
      {finishedError && <div role="alert" className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{finishedError} <button type="button" className="underline" onClick={() => void reloadFinished()}>Reload stock</button></div>}
      {customerNotice && <p role="status" className="mt-3 rounded-card bg-emerald-50 p-3 text-sm text-emerald-800">{customerNotice}</p>}
      {addingCustomer && <AddSalesOrderCustomer initialName={draft.customerId ? '' : draft.customerName} initialType={draft.customerType || 'B2B'} existing={customers} onBusy={setCustomerSaving} onCancel={() => { setAddingCustomer(false); requestAnimationFrame(() => focus('order-customer')); }} onUseExisting={customer => { setDraft(current => ({ ...current, customerId: customer.id, customerName: customer.name, customerContact: undefined })); setAddingCustomer(false); }} onSaved={customer => {
        setOptions(current => ({ ...current, customers: [...current.customers.filter(option => option.id !== customer.id), { id: customer.id, name: customer.name }].sort((a, b) => a.name.localeCompare(b.name)) }));
        setDraft(current => ({ ...current, customerId: customer.id, customerName: customer.name, customerType: customer.customerType ?? 'B2B', customerContact: { customerId: customer.id, name: customer.name, contactPerson: customer.contactPerson, telephone: customer.phone, email: customer.email ?? '', billingAddress: customer.billingAddress ?? '', deliveryAddress: customer.deliveryAddress ?? '', tin: customer.tin ?? '', customerType: customer.customerType ?? 'B2B' } }));
        setCustomerNotice(`${customer.name} saved and selected.`); setAddingCustomer(false);
        requestAnimationFrame(() => focus('order-marketing'));
      }} />}
      <form hidden={addingCustomer} onSubmit={submit} noValidate className="mt-5 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm text-gray-600">Order No (automatic)<input aria-label="Order No" readOnly tabIndex={-1} value="Assigned when saved" className={`${ENTRY_INPUT} mt-1 bg-gray-50`} /></label>
          <label className="text-sm text-gray-600">Date<DateInput aria-label="Date"  readOnly tabIndex={-1} value={draft.date} className={`${ENTRY_INPUT} mt-1 bg-gray-50`} /></label>
          <div className="text-sm text-gray-600"><label htmlFor="order-customer" className="mb-1 block">Customer *</label><SearchSelect label="Customer" inputId="order-customer" value={draft.customerName} options={customers} error={liveErrors.customerName} onChange={value => setDraft({ ...draft, customerName: value, customerId: undefined, customerContact: undefined })} onSelect={option => setDraft({ ...draft, customerName: option.name, customerId: option.id, customerContact: undefined })} onAdvance={() => focus('order-marketing')} /><button type="button" disabled={submitting} onClick={() => { setCustomerNotice(''); setAddingCustomer(true); }} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-navy underline"><Plus size={14} /> Add new customer</button></div>
          <div className="text-sm text-gray-600"><label htmlFor="order-marketing" className="mb-1 block">Marketing Person *</label><SearchSelect label="Marketing Person" inputId="order-marketing" value={draft.marketingPersonName} options={staff} error={liveErrors.marketingPersonName} onChange={value => setDraft({ ...draft, marketingPersonName: value })} onSelect={option => setDraft({ ...draft, marketingPersonName: option.name })} onAdvance={() => focus('customer-type-B2B')} /></div>
          <fieldset><legend className="mb-1 text-sm text-gray-600">Customer Type *</legend><div className="flex gap-2">{(['B2B', 'B2C'] as const).map(type => <label key={type} className={`flex cursor-pointer items-center gap-2 rounded-card border px-4 py-2 text-sm ${draft.customerType === type ? 'border-navy bg-navy/5 text-navy' : 'border-gray-200 text-gray-600'}`}><input id={`customer-type-${type}`} type="radio" name="customer-type" value={type} checked={draft.customerType === type} onChange={() => setDraft({ ...draft, customerType: type })} onKeyDown={event => advance(event, 'order-requisition')} />{type}</label>)}</div>{error(liveErrors.customerType)}</fieldset>
          <label className="text-sm text-gray-600">Requisition Order<input id="order-requisition" value={draft.requisitionOrder} onChange={event => setDraft({ ...draft, requisitionOrder: event.target.value })} onKeyDown={event => advance(event, `item-${draft.items[0].id}`)} className={`${ENTRY_INPUT} mt-1`} /></label>
        </div>
        <div className="flex flex-wrap gap-4"><label>Price basis<select aria-label="Order price tax basis" className={ENTRY_INPUT} value={draft.commercialPricing?.taxMode ?? 'exclusive'} onChange={e => setDraft({ ...draft, commercialPricing: { taxMode: e.target.value as 'inclusive' | 'exclusive', discount: draft.commercialPricing?.discount ?? 0, roundingPolicy: 'Line amounts, VAT and total rounded to 2 decimals.' } })}><option value="exclusive">Rates exclude VAT</option><option value="inclusive">Rates include VAT</option></select></label><label>Currency<input aria-label="Transaction currency" required value={draft.currency ?? ''} onChange={e => setDraft({ ...draft, currency: e.target.value.toUpperCase() })} className={ENTRY_INPUT} />{error(liveErrors.currency)}</label></div>
        <section aria-label="Order items" className="rounded-card border border-gray-200">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3"><h3 className="font-medium text-navy">Items</h3><span className="text-xs text-gray-500">{effective.items.length} item(s)</span></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr>{['Item', 'Fulfillment Source', 'Quantity', 'Unit', 'Rate', 'Amount', 'Action'].map(label => <th key={label} scope="col" className="px-3 py-3 font-medium">{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100">{draft.items.map((item, i) => { const available = getAvailableStock(item.itemId, item.itemName, item.unit); return <Fragment key={item.id}><tr className="align-top">
              <td className="w-[35%] px-3 py-3">{item.fulfillmentSource === 'manufacturing' && <label className="mb-2 block text-xs">Product entry<select aria-label={`Product entry ${i + 1}`} value={item.itemId || existingEntry[item.id] ? 'existing' : 'manual'} onChange={e => { setExistingEntry(current => ({ ...current, [item.id]: e.target.value === 'existing' })); updateItem(item.id, { itemId: undefined, itemName: '', unit: '', modelId: undefined, modelRevision: undefined, jobRouting: [newRoutingStage()], specifications: undefined }); }} className={ENTRY_INPUT}><option value="manual">Enter a custom product manually</option><option value="existing">Select existing item (zero available stock)</option></select></label>}{item.fulfillmentSource === 'manufacturing' && !item.itemId && !existingEntry[item.id] ? <input id={`item-${item.id}`} aria-label={`Custom product ${i + 1}`} value={item.itemName} onChange={e => updateItem(item.id, { itemName: e.target.value })} className={ENTRY_INPUT} /> : <SearchSelect inputId={`item-${item.id}`} label={`Item ${i + 1}`} value={item.itemName} options={items} error={errorFor(item, 'item')} onChange={value => updateItem(item.id, { itemName: value, itemId: undefined, unit: '' })} onSelect={option => { const selected = FINISHED_GOODS.find(product => product.id === option.id); if (!selected) return; updateItem(item.id, { itemId: selected.id, itemName: finishedGoodLabel(selected), unit: selected.unit, fulfillmentSource: item.fulfillmentSource ?? 'stock' }); }} onAdvance={() => focus(`quantity-${item.id}`)} />}{item.fulfillmentSource === 'manufacturing' && <div className="mt-3 space-y-2"><label>Existing Product Model<select aria-label={`Product model ${i + 1}`} value={item.modelId ?? ''} onChange={e => { const model = models.find(m => m.id === e.target.value); updateItem(item.id, { modelId: model?.id, modelRevision: model?.revision, jobRouting: item.jobRouting ?? [newRoutingStage()], specifications: model?.specifications ?? '', unit: item.itemId ? item.unit : model?.productionBatchUnit ?? model?.batchUnit ?? model?.defaultUnit ?? item.unit, itemName: item.itemName || model?.description || model?.name || '' }); }} className={ENTRY_INPUT}><option value="">Select model</option>{models.map(m => <option key={m.id} value={m.id}>{m.name} · Revision {m.revision}</option>)}</select></label><button type="button" onClick={() => setShowModels(true)} className="text-xs text-navy underline">Create New Custom Model</button><label>Specifications<textarea aria-label={`Specifications ${i + 1}`} value={item.specifications ?? ''} onChange={e => updateItem(item.id, { specifications: e.target.value })} className={ENTRY_INPUT} /></label><label>Required Delivery Date<DateInput value={item.requiredDate ?? ''} onValueChange={dateValue => updateItem(item.id, { requiredDate: dateValue })} className={ENTRY_INPUT} /></label><p className="text-xs text-gray-500">The model supplies the material recipe. Configure this item’s production steps below.</p></div>}{item.fulfillmentSource === 'manufacturing' && !item.itemId && error(errorFor(item, 'item'))}{manufacturingStockError(item) && <p role="alert" className="mt-1 text-xs text-red-600">{manufacturingStockError(item)}</p>}{available !== undefined && <p className="mt-1 text-xs text-gray-500">Available: {available.toLocaleString('en-IN')} {item.unit}</p>}{available !== undefined && item.quantity > available && <p role="status" className="mt-1 text-xs text-amber-700">Requested quantity exceeds currently available stock.</p>}</td>
              <td className="px-3 py-3"><select required aria-label={`Fulfillment source ${i + 1}`} value={item.fulfillmentSource ?? ''} onChange={e => updateItem(item.id, { fulfillmentSource: e.target.value as SalesOrderItem['fulfillmentSource'], ...(e.target.value === 'manufacturing' ? { jobRouting: item.jobRouting ?? [newRoutingStage()] } : {}) })} className={ENTRY_INPUT}><option value="">Select source</option><option value="stock">Existing Finished Goods Stock</option><option value="manufacturing">Manufacture / Create Job Card</option></select>{error(errorFor(item, 'source'))}</td>
              <td className="px-3 py-3"><NumberInput id={`quantity-${item.id}`} aria-label={`Quantity ${i + 1}`} step="any" min="0" value={Number.isNaN(item.quantity) ? '' : item.quantity} onChange={event => updateItem(item.id, { quantity: parseNumericText(event.target.value) })} onKeyDown={event => advance(event, `rate-${item.id}`)} className={`${ENTRY_INPUT} min-w-[100px]`} />{error(errorFor(item, 'quantity'))}</td>
              <td className="px-3 py-3"><select aria-label={`Unit ${i + 1}`} value={item.unit} onChange={event => updateItem(item.id, { unit: event.target.value })} className={ENTRY_INPUT}><option value="">Select</option>{[...new Set([...FINISHED_GOODS.map(value => value.unit), ...models.flatMap(m => [m.productionBatchUnit, m.batchUnit, m.defaultUnit]).filter((unit): unit is string => !!unit), 'pcs'])].map(unit => <option key={unit}>{unit}</option>)}</select>{error(errorFor(item, 'unit'))}</td>
              <td className="px-3 py-3"><NumberInput id={`rate-${item.id}`} aria-label={`Rate ${i + 1}`} min="0" step="0.01" value={Number.isNaN(item.unitPrice) ? '' : item.unitPrice} onChange={event => updateItem(item.id, { unitPrice: parseNumericText(event.target.value) })} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); nextItem(i); } }} className={`${ENTRY_INPUT} min-w-[100px]`} />{error(errorFor(item, 'price'))}</td>
              <td className="whitespace-nowrap px-3 py-5 font-medium tabular-nums text-navy"><output aria-label={`Amount ${i + 1}`} aria-live="polite">{money(lineTotal(item.quantity, item.unitPrice))}</output></td>
              <td className="px-3 py-3"><button data-button-icon type="button" disabled={draft.items.length === 1} aria-label={`Remove Item ${i + 1}`} onClick={() => setDraft({ ...draft, items: draft.items.filter(value => value.id !== item.id) })} className="rounded-card p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><Trash2 size={16} /></button></td>
            </tr><tr><td colSpan={7} className="border-t border-gray-100 bg-white p-4"><fieldset className="space-y-3"><legend className="mb-2 text-sm font-semibold text-navy">VAT / LED · {item.itemName || `Item ${i + 1}`}</legend>
              <label className="inline-flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" aria-label={`Apply VAT item ${i + 1}`} checked={item.vatApplicable !== false} onChange={event => { const vatApplicable = event.target.checked; let ledSnapshot = item.ledSnapshot; if (item.led?.applies) { try { ledSnapshot = calculateConfiguredLED(item.led, item.quantity * item.unitPrice / (draft.commercialPricing?.taxMode === 'inclusive' && vatApplicable ? 1 + (draft.taxRate ?? 0) / 100 : 1), undefined, draft.currency ?? ''); } catch { ledSnapshot = undefined; } } updateItem(item.id, { vatApplicable, ledSnapshot }); }} /> Apply VAT (18%) to this item</label>
              <LEDFields showVAT={item.vatApplicable !== false} value={item.led} onChange={(led, ledSnapshot) => updateItem(item.id, { led, ledSnapshot })} productId={item.itemId} modelId={item.modelId} quantity={item.quantity} unit={item.unit} date={draft.date} currency={draft.currency ?? ''} netSelling={item.quantity * item.unitPrice / (draft.commercialPricing?.taxMode === 'inclusive' && item.vatApplicable !== false ? 1 + (draft.taxRate ?? 0) / 100 : 1)} />
              {error(errorFor(item, 'led'))}
            </fieldset></td></tr>{item.fulfillmentSource === 'manufacturing'  && <tr><td colSpan={7} className="border-t border-gray-100 bg-gray-50/50 p-4">
                <h4 className="mb-3 font-semibold text-navy">Production steps · {item.itemName || `Item ${i + 1}`}</h4>
                <RoutingFields stages={item.jobRouting ?? []} onChange={jobRouting => updateItem(item.id, { jobRouting })} />
                {error(errorFor(item, 'item'))}
                <p className="mt-3 text-xs text-gray-500">These steps are saved with this order and used when manager approval creates its Job Card.</p>
              </td></tr>}</Fragment>; })}</tbody>
          </table></div>
        </section>

        <div className="flex flex-col justify-between gap-4 sm:flex-row"><div><button type="button" onClick={addItem} className="inline-flex items-center gap-1 rounded-card border border-gray-200 px-3 py-2 text-sm text-navy"><Plus size={16} /> Add Item</button>{error(liveErrors.items)}</div><dl className="w-full space-y-3 rounded-card bg-gray-50 p-4 sm:w-72"><div className="flex justify-between text-sm text-gray-600"><dt>Subtotal</dt><dd>{money(summary.subtotal)}</dd></div>{commercialTotals && <><div className="flex justify-between text-sm"><dt>VAT {draft.taxRate ?? 0}% {draft.commercialPricing?.taxMode === 'inclusive' ? '(included)' : ''}</dt><dd>{money(commercialTotals.tax)}</dd></div><div className="flex justify-between text-sm"><dt>LED</dt><dd>{money(commercialTotals.led ?? 0)}</dd></div></>}<div className="flex justify-between border-t border-gray-200 pt-3 font-semibold text-navy"><dt>Order Total</dt><dd><output aria-live="polite">{incompleteLED?'Complete LED weight/conversion/FX inputs':`${draft.currency ?? ""} ${(totalWithLED??summary.total*(1+(draft.taxRate??0)/100)).toFixed(2)}`}</output></dd></div></dl></div>
        <p className="rounded-card border bg-sky-50 p-3 text-sm">This order starts as a draft. Project Manager, Production Manager or Admin approval creates a Job Card for manufacturing items. Stock-only items do not require a Job Card.</p>
        {error(errors.form)}
        <div className="flex justify-end gap-2 border-t border-gray-200 pt-4 flex-wrap max-w-full"><button type="button" onClick={onClose} className="rounded-card border border-gray-200 px-4 py-2 text-sm text-gray-600">Cancel</button><button type="submit" disabled={submitting || optionsLoading || finishedLoading || !!optionsError || !!finishedError} className="rounded-card bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{submitting ? 'Creating…' : 'Create Order'}</button></div>
      </form>
    </div>
  </div>;
}
