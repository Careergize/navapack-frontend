import { NumberInput } from '@erp/components/ui/NumberInput';
import { DateInput } from '../../../components/DateInput';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { ENTRY_INPUT, SearchSelect } from '@erp/components/ui/SearchSelect';
import { useInventory } from '@erp/context/InventoryContext';
import { useJobCards } from '@erp/context/JobCardsContext';
import { useConfirmSharedSave, useRefreshSharedEntry, useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import { useSalesOrders } from '@erp/context/SalesOrdersContext';
import { finishedBalance, finishedGoodLabel } from '@erp/lib/finishedGoodsData';
import { jobCardEligibleItems } from '@erp/lib/jobOrderEligibility';
import { reserved } from '@erp/lib/fulfillment';
import { workflowRequest } from '@erp/lib/productionWorkflowApi';
import { validateRouting } from '@erp/lib/productionRouting';
import { today } from '@erp/lib/salesOrders';
import type { ClientJobDetails, JobCard, JobProductionStage, Model } from '@erp/types';
import { RoutingFields, newRoutingStage } from './RoutingFields';
import { JOB_BUTTON, JOB_PRIMARY } from './JobCardUI';
import { costingProductName, type CostingProductOption } from './JobMixing';

import { ManualJobSection, StageDetailsFields } from './ManualJobDetails';

export function NewManualJobCard({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { load, cards } = useJobCards();
  const { orders, loading: ordersLoading, loadError: ordersError, reloadOrders } = useSalesOrders();
  const { finishedProducts, finishedMovements, ledger, finishedLoading, finishedError, reloadFinished } = useInventory();
  const [source, setSource] = useState<'order' | 'manual'>('order');
  const [orderId, setOrderId] = useState('');
  const [orderItemId, setOrderItemId] = useState('');
  const [referenceOrderId, setReferenceOrderId] = useState('');
  const approvedOrders = orders.filter(order => !!order.salesOrderApproval || order.status === 'Approved');
  const selectedOrder = approvedOrders.find(order => order.id === orderId);
  const eligibleItems = (items: import('@erp/types').SalesOrderItem[]) => jobCardEligibleItems(items, finishedProducts, finishedMovements);
  const productionItems = selectedOrder ? eligibleItems(selectedOrder.items) : [];
  const selectedLine = productionItems.find(item => item.id === orderItemId) ?? productionItems[0];
  const manufacturingOrder = !finishedLoading && !finishedError && productionItems.length > 0;
  const linkedCard = cards.find(card => card.salesOrderId === orderId || selectedOrder?.jobCardIds.includes(card.id));
  const [costingProducts, setCostingProducts] = useState<CostingProductOption[]>([]);
  const [costingMixId, setCostingMixId] = useState('');
  const canEditMix = useSharedEntryAccess('costing-mixing').writable;
  const confirmSharedSave = useConfirmSharedSave();
  const refreshSharedEntry = useRefreshSharedEntry();
  const [mixEdits, setMixEdits] = useState<Record<string, { item: string; actualKg: string }>>({});
  const [mixChanged, setMixChanged] = useState(false);
  const selectedCosting = costingProducts.find(p => p.mix.id === costingMixId);
  const actualTotal = selectedCosting?.mix.lines.reduce((sum, row) => sum + (row.actualKg ?? 0), 0) ?? 0;
  useEffect(() => {
    const lines = selectedCosting?.mix.lines ?? [];
    const basis = actualTotal > 0 ? 'actualKg' : 'kg';
    const total = lines.reduce((sum, row) => sum + (row[basis] ?? 0), 0);
    let remaining = 100_000_000;
    setMixEdits(Object.fromEntries(lines.map((row, index) => {
      const units = total <= 0 ? 0 : index === lines.length - 1 ? remaining :
        Math.min(remaining, Math.round((row[basis] ?? 0) / total * 100_000_000));
      remaining -= units;
      return [row.id, { item: row.item, actualKg: String(units / 1_000_000) }];
    })));
    setMixChanged(false);
  }, [selectedCosting, actualTotal]);
  const mixTotal = Object.values(mixEdits).reduce((sum, row) => sum + Number(row.actualKg), 0);
  const updateMix = (id: string, change: Partial<{ item: string; actualKg: string }>) => {
    setMixEdits(current => ({ ...current, [id]: { ...current[id], ...change } }));
    setMixChanged(true);
  };
  const [models, setModels] = useState<Model[]>([]), [loading, setLoading] = useState(true);
  const [optionsError, setOptionsError] = useState(''), [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState('manual'), [itemId, setItemId] = useState<string>();
  const [name, setName] = useState(''), [quantity, setQuantity] = useState('');
  const [modelId, setModelId] = useState(''), [due, setDue] = useState(today), [specifications, setSpecifications] = useState('');
  const [details, setDetails] = useState<ClientJobDetails>({});
  const [customerName, setCustomerName] = useState('');
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>([]);
  const [stages, setStages] = useState<JobProductionStage[]>(() => [newRoutingStage()]);
  const [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const creationKey = useRef(crypto.randomUUID()), locked = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => { void reloadOrders(); void load(); }, [reloadOrders, load]);
  const submitOrder = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedOrder || (!linkedCard && !manufacturingOrder) || locked.current) return;
    const openOrderJob = (card: JobCard) => {
      const item = card.manufacturingItems?.find(child => child.salesOrderItemId === selectedLine?.id);
      onClose();
      navigate(`/job-cards/${item?.id ?? card.id}`);
    };
    if (linkedCard) { openOrderJob(linkedCard); return; }
    locked.current = true; setSaving(true); setError('');
    try {
      const card = await workflowRequest<JobCard>(`orders/${orderId.replace('wf-order-', '')}/allocate/`, {});
      await Promise.all([load(), reloadOrders()]); openOrderJob(card);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create Job Card.'); locked.current = false; setSaving(false); }
  };
  useEffect(() => {
    let active = true; setLoading(true); setOptionsError('');
    workflowRequest<{ models: Model[]; customers?: { id: string; name: string }[]; costingProducts?: CostingProductOption[] }>('order-options/').then(data => { if (active) { setModels(data.models); setCustomers(data.customers ?? []); setCostingProducts(data.costingProducts ?? []); } })
      .catch(e => { if (active) setOptionsError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; dialog.current?.querySelector<HTMLElement>('button')?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  const available = (id: string) => {
    const product = finishedProducts.find(p => p.id === id);
    if (!product) return undefined;
    const balance = finishedBalance(product, finishedMovements).currentStock;
    return balance === null ? undefined : balance - reserved(ledger, id);
  };
  const selectedModel = models.find(m => m.id === modelId);
  const modelUnit = selectedModel?.productionBatchUnit ?? selectedModel?.batchUnit ?? selectedModel?.defaultUnit ?? '';
  const selectedProduct = finishedProducts.find(product => product.id === itemId);
  const unit = selectedCosting ? 'kg' : mode === 'existing' ? selectedProduct?.unit ?? '' : modelUnit;
  const unitMismatch = !selectedCosting && !!unit && !!modelUnit && unit !== modelUnit;
  const updateStages = (next: JobProductionStage[]) => {
    const updated: JobProductionStage[] = [];
    for (const step of next) {
      const previous = updated.at(-1);
      const output = previous?.expectedOutput;
      const waste = previous?.expectedWasteQuantity;
      const unitsMatch = previous?.outputUnit &&
        previous.outputUnit.toLowerCase() === previous.wasteUnit?.toLowerCase() &&
        previous.outputUnit.toLowerCase() === step.outputUnit?.toLowerCase();
      updated.push(previous ? { ...step, expectedOutput: unitsMatch && output != null &&
        waste != null && waste <= output ? Number((output - waste).toFixed(6)) : undefined } : step);
    }
    setStages(updated);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (locked.current) return; setError('');
    const model = models.find(m => m.id === modelId);
    const jobQuantity = selectedCosting ? 100 : Number(quantity);
    if (!name.trim() || (!selectedCosting && !model) || !unit || !Number.isFinite(jobQuantity) || jobQuantity <= 0 || !due || due < today()) { setError('Select a product with a complete recipe and enter a delivery date on or after today.'); return; }
    if (unitMismatch) { setError(`The product unit (${unit}) differs from the model output unit (${modelUnit}). Select a model with the same output unit.`); return; }
    if (mode === 'existing' && !selectedCosting && !finishedProducts.some(product => product.id === itemId)) { setError('Select an existing product from the list.'); return; }
    if (!mixChanged && selectedCosting && (actualTotal <= 0 || selectedCosting.mix.lines.some(row => row.actualKg == null || row.actualKg < 0))) { setError('Complete the saved mixing recipe for every material first.'); return; }
    if (mixChanged && (Math.abs(mixTotal - 100) > 0.0000001 ||
      Object.values(mixEdits).some(row => !row.item.trim() || !row.actualKg.trim() || !Number.isFinite(Number(row.actualKg)) || Number(row.actualKg) < 0))) {
      setError('Enter each material and a nonnegative quantity. Mixing must total 100 kg.');
      return;
    }
    const costingMixEdits = mixChanged ? Object.fromEntries(Object.entries(mixEdits).map(([id, row]) =>
      [id, { item: row.item.trim(), actualKg: Number(row.actualKg) }])) : undefined;
    try { validateRouting(stages); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Complete the production steps.'); return; }
    locked.current = true; setSaving(true);
    try {
      if (costingMixEdits) await confirmSharedSave();
      const card = await workflowRequest<JobCard>('jobs/', { creationKey: creationKey.current, itemName: name.trim(), itemId: mode === 'existing' ? itemId : undefined, ...(!selectedCosting ? { quantity: jobQuantity, unit, modelId: model!.id, modelRevision: model!.revision } : { costingMixId, costingMixVersion: selectedCosting.version, mixingBatchKg: jobQuantity, costingMixEdits }), requiredDate: due, specifications, carryProduction: true, jobRouting: stages, clientDetails: { ...details, stageSettings: Object.fromEntries(stages.flatMap(step => details.stageSettings?.[step.id] ? [[step.id, details.stageSettings[step.id]]] : [])), manualReference: orders.find(order => order.id === referenceOrderId)?.orderNumber ?? details.manualReference ?? '' }, customerName: customerName.trim() });
      await Promise.all([load(), ...(costingMixEdits
        ? [refreshSharedEntry('costing-mixing').catch(() => undefined)] : [])]);
      onClose(); navigate(`/job-cards/${card.id}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create Job Card.'); locked.current = false; setSaving(false); }
  };
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/30 p-4" role="dialog" aria-modal="true" aria-labelledby="manual-job-title" onKeyDown={event => {
    if (event.key === 'Escape' && !saving) { event.preventDefault(); event.stopPropagation(); onClose(); }
    if (event.key === 'Tab') {
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary') ?? []);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  }}><div ref={dialog} className="max-h-[95vh] w-full max-w-4xl overflow-y-auto rounded-card bg-white p-6 shadow-xl">
    <div className="flex items-start justify-between gap-4 border-b border-gray-200 pb-4"><div><h2 id="manual-job-title" className="text-lg font-semibold text-navy">Create Job Card</h2><p className="text-sm text-gray-500">Choose an approved Sales Order or prepare a manual production Job Card.</p></div>
      <button type="button" aria-label="Close Create Job Card" title="Close" disabled={saving} onClick={onClose} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 text-gray-500 transition hover:border-gray-300 hover:bg-gray-100 hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy disabled:opacity-40"><X size={18} /></button></div>
    <label className="mt-4 block text-sm">Job Card source<select className={ENTRY_INPUT} value={source} disabled={saving} onChange={e => { setSource(e.target.value as 'order' | 'manual'); setError(''); }}><option value="order">Approved Sales Order</option><option value="manual">Manual production</option></select></label>
    {source === 'order' ? <form onSubmit={submitOrder} className="mt-4 space-y-4">
      {ordersLoading && <p role="status">Loading approved Sales Orders…</p>}
      {ordersError && <p role="alert" className="text-red-700">{ordersError} <button type="button" onClick={() => void reloadOrders()} className={JOB_BUTTON}>Retry</button></p>}
      <label className="block text-sm">Sales Order<select required className={ENTRY_INPUT} value={orderId} disabled={saving || ordersLoading} onChange={e => { setOrderId(e.target.value); setOrderItemId(''); setError(''); }}>
        <option value="">Select approved Sales Order</option>
        {approvedOrders.map(order => <option key={order.id} value={order.id}>{order.orderNumber} · {order.customerName}</option>)}
      </select></label>
      {finishedError && <p role="alert" className="text-red-700">{finishedError} <button type="button" onClick={() => void reloadFinished()} className={JOB_BUTTON}>Reload stock</button></p>}
      {!ordersLoading && !ordersError && approvedOrders.length === 0 && <p className="text-sm text-gray-500">No approved Sales Orders are available.</p>}
      {selectedOrder && <div className="space-y-2 rounded border p-3"><p className="font-medium">{selectedOrder.customerName}</p>
        {manufacturingOrder && <label className="block text-sm">Manufacturing item<select className={ENTRY_INPUT}
          value={selectedLine?.id ?? ''} disabled={saving} onChange={event => setOrderItemId(event.target.value)}>
          {productionItems.map(item => <option key={item.id} value={item.id}>{item.itemName}</option>)}
        </select></label>}
        {manufacturingOrder && selectedLine && <div className="text-sm">
          <p>{selectedLine.quantity} {selectedLine.unit}</p>
          {selectedLine.specifications && <p className="whitespace-pre-wrap">{selectedLine.specifications}</p>}
        </div>}
        {linkedCard && <p className="text-sm text-gray-600">Job Card already exists: {linkedCard.jobCardNumber}</p>}
        {finishedLoading && <p role="status">Checking production eligibility?</p>}
        {!finishedLoading && !finishedError && !manufacturingOrder && <p className="text-sm text-gray-600">This order has no manufacturing items. Stock items do not require a Job Card.</p>}
        {!selectedOrder.salesOrderApproval && <p className="text-sm text-amber-700">The order is marked Approved, but its approval record is missing. Confirm approval before creating a Job Card.</p>}
      </div>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} disabled={saving} className={JOB_BUTTON}>Cancel</button>
        <button type="submit" disabled={!selectedOrder || saving || ordersLoading || (!linkedCard && (!manufacturingOrder || !selectedOrder.salesOrderApproval))} className={JOB_PRIMARY}>{saving ? 'Creating…' : linkedCard ? 'View Job Card' : 'Create Job Card'}</button></div>
    </form> : <>
    {loading && <p role="status">Loading production models…</p>}
    {optionsError && <p role="alert">{optionsError} <button onClick={() => setAttempt(n => n + 1)} className={JOB_BUTTON}>Retry models</button></p>}
    {finishedError && mode === 'existing' && <p role="alert">{finishedError} <button onClick={() => void reloadFinished()} className={JOB_BUTTON}>Reload stock</button></p>}
    <form onSubmit={submit} className="mt-5 space-y-4"><fieldset disabled={saving} className="space-y-4">
      <fieldset className="space-y-3 rounded-card border p-4">
        <legend className="px-2 font-semibold text-navy">1. Sales Order or job reference</legend>
        <label className="block text-sm">Sales Order reference<select value={referenceOrderId} onChange={event => setReferenceOrderId(event.target.value)} className={ENTRY_INPUT}>
          <option value="">Enter a manual reference</option>
          {orders.map(order => <option key={order.id} value={order.id}>{order.orderNumber} ? {order.customerName}</option>)}
        </select></label>
        {ordersLoading && <p role="status">Loading Sales Orders?</p>}
        {ordersError && <p role="alert">{ordersError} <button type="button" className={JOB_BUTTON} onClick={() => void reloadOrders()}>Retry</button></p>}
        {!referenceOrderId && <label className="block text-sm">Manual reference<input maxLength={2000} value={details.manualReference ?? ''} onChange={event => setDetails({ ...details, manualReference: event.target.value })} className={ENTRY_INPUT} /></label>}
      </fieldset>
      <p className="text-xs text-gray-600">Job Card number and creation date are assigned when saved.</p>
      <h3 className="font-semibold text-navy">2. Item / product details</h3>
      <label className="block text-sm">Product entry<select className={ENTRY_INPUT} value={mode} onChange={e => { setMode(e.target.value); setItemId(undefined); setCostingMixId(''); setName(''); setModelId(''); setStages([newRoutingStage()]); }}><option value="manual">New product</option><option value="existing">Existing product</option></select></label>
      <p className="text-xs text-gray-500">Production quantity is the additional quantity to manufacture. Current stock is shown for reference.</p>
      {mode === 'manual' ? <label className="block text-sm">Product name<input required value={name} onChange={e => setName(e.target.value)} className={ENTRY_INPUT} /></label> : <SearchSelect label="Existing product" value={name} options={[...costingProducts.map(p => ({ id: `mix:${p.mix.id}`, name: costingProductName(p.mix), detail: 'Saved mixing recipe' })), ...finishedProducts.map(p => ({ id: `stock:${p.id}`, name: finishedGoodLabel(p), detail: available(p.id) === undefined ? 'Finished Goods · stock not recorded' : `Finished Goods · available: ${available(p.id)} ${p.unit}` }))]} onChange={value => { setName(value); setItemId(undefined); setCostingMixId(''); }} onSelect={option => { setItemId(option.id.startsWith('stock:') ? option.id.slice(6) : undefined); setCostingMixId(option.id.startsWith('mix:') ? option.id.slice(4) : ''); setName(option.name); setModelId(''); setStages([newRoutingStage()]); }} />}
      {selectedProduct && <dl className="grid gap-2 rounded border p-3 text-sm sm:grid-cols-3">
        <div><dt className="font-medium">Product details</dt><dd>{selectedProduct.itemDetails || '?'}</dd></div>
        <div><dt className="font-medium">Size</dt><dd>{selectedProduct.size || '?'}</dd></div>
        <div><dt className="font-medium">Packing size</dt><dd>{selectedProduct.packingSize || '?'}</dd></div>
      </dl>}
      {!selectedCosting && <label className="block text-sm">Production model / material recipe<select required className={ENTRY_INPUT} value={modelId} onChange={e => { setModelId(e.target.value); }}><option value="">Select saved model</option>{models.map(m => <option key={m.id} value={m.id}>{m.name} · Revision {m.revision}</option>)}</select></label>}
      <div className="grid gap-4 sm:grid-cols-3">{!selectedCosting && <label>Production quantity<NumberInput required min="0" step="any" value={quantity} onChange={e => setQuantity(e.target.value)} className={ENTRY_INPUT} /></label>}<label>Output unit<input aria-label="Output unit" placeholder={mode === 'existing' ? 'Select an existing product' : 'Select a production model'} required value={unit} readOnly className={`${ENTRY_INPUT} bg-gray-50`} /></label><label>Input unit<input value={stages[0]?.inputUnit || ''} placeholder="Set in Step 1" readOnly className={`${ENTRY_INPUT} bg-gray-50`} /></label><label>Required date<DateInput required min={today()} value={due} onValueChange={dateValue => setDue(dateValue)} className={ENTRY_INPUT} /></label></div>
      <p className="text-xs text-gray-500">Output unit comes from the selected product or the model production output.</p>{unitMismatch && <p role="alert" className="text-sm text-red-700">Product unit {unit} does not match model output unit {modelUnit}. Select a matching model.</p>}
      <label className="block">Specifications<textarea value={specifications} onChange={e => setSpecifications(e.target.value)} className={ENTRY_INPUT} /></label>
      <SearchSelect label="Customer (optional)" value={customerName} options={customers} onChange={setCustomerName} onSelect={option => setCustomerName(option.name)} />
      <ManualJobSection section="product" details={details} onChange={setDetails} />
      <h3 className="font-semibold text-navy">3. Department routing</h3>
      {selectedCosting && <fieldset className="space-y-3 rounded-card border p-4">
        <legend className="px-2 font-semibold text-navy">RM Mixing</legend>
        <p className="text-sm">100 kg recipe basis. {canEditMix ? 'Saving edited rows also updates the linked Costing recipe.' : 'Users with Costing edit access can update this recipe.'}</p>
        <table className="w-full text-left text-sm">
          <thead><tr><th className="p-2">Material</th><th className="p-2">Quantity (kg)</th></tr></thead>
          <tbody>{Object.entries(mixEdits).map(([id, row], index) => <tr key={id}>
            <td className="p-2"><input aria-label={`Material ${index + 1}`} className={ENTRY_INPUT} readOnly={!canEditMix} value={row.item} onChange={event => updateMix(id, { item: event.target.value })} /></td>
            <td className="p-2"><NumberInput aria-label={`Mixing kg ${index + 1}`} className={ENTRY_INPUT} readOnly={!canEditMix} min="0" step="any" value={row.actualKg} onChange={event => updateMix(id, { actualKg: event.target.value })} /></td>
          </tr>)}</tbody>
          <tfoot><tr><th className="p-2">Total</th><td className="p-2"><output>{mixTotal.toFixed(6).replace(/\.?0+$/, '')} kg</output></td></tr></tfoot>
        </table>
      </fieldset>}
      {selectedModel?.recipe?.length ? <div className="rounded border p-3 text-sm"><p className="font-medium">Saved model recipe</p>
        {selectedModel.recipe.map(row => <p key={row.materialId}>{row.name} · {selectedModel.recipeMode === 'percentages' ? `${row.percentage}%` : `${row.quantity} ${row.unit}`}</p>)}
      </div> : null}
      <RoutingFields stages={stages} onChange={updateStages} requireOperators carryProduction renderStepDetails={step =>
        <StageDetailsFields value={details.stageSettings?.[step.id]} onChange={value =>
          setDetails(current => ({ ...current, stageSettings: { ...current.stageSettings, [step.id]: value } }))} />} />
      <ManualJobSection section="settings" details={details} onChange={setDetails} />
      <ManualJobSection section="handling" details={details} onChange={setDetails} />
      <ManualJobSection section="notes" details={details} onChange={setDetails} />
    </fieldset>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2 flex-wrap max-w-full"><button type="button" disabled={saving} onClick={onClose} className={JOB_BUTTON}>Cancel</button><button type="submit" disabled={saving || loading || !!optionsError || (mode === 'existing' && (finishedLoading || !!finishedError))} className={JOB_PRIMARY}>{saving ? 'Creating…' : 'OK — Create Job Card & Send for Review'}</button></div>
    </form></>}
  </div></div>;
}
