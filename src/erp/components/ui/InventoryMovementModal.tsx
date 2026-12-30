import { NumberInput } from '@erp/components/ui/NumberInput';
import type { ReceiptDefaults } from '@erp/lib/finishedReceiptDefaults';
import { DateInput } from '../../../components/DateInput';
import { useConfirmSharedSave, useSharedEntry, useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { ENTRY_INPUT, SearchSelect } from './SearchSelect';
import { rawBagKilograms } from '@erp/lib/rawBagReceipt';
import { useUnits } from '@erp/lib/unitsApi';
import { finishedGoodLabel, type FinishedReceiptPricing } from '@erp/lib/finishedGoodsData';
import { useInventory } from '@erp/context/InventoryContext';
import type { RawCategory } from '@erp/lib/rawMaterialData';
import { RawMaterialQuickCreate } from './RawMaterialQuickCreate';
import { FinishedItemQuickCreate } from './FinishedItemQuickCreate';

export interface InventoryOption { receiptDefaults?: ReceiptDefaults; id: string; name: string; category: string; unit: string; available: number | null; openingDate?: string; detail?: string; fields?: [string, string][]; pieces?: number | null; customer?: string }
export type RawReceiptDraft = {
  sourceCategory: 'LOCAL' | 'IMPORTED'; category: string; selectedUnit: string; materialId: string;
  name: string; bags: string; kgPerBag: string; date: string; quantity: string; reference: string;
  remarks: string; requestId: string; costingId: string;
};
export interface InventoryEntry { costingId?: string; requestId?: string; bagCount?: number; kgPerBag?: string; sourceCategory?: 'LOCAL' | 'IMPORTED'; movementPurpose?: 'transfer' | 'waste' | 'adjustment'; date: string; materialId: string; quantity: number; reference: string; remarks: string; customer?: string; pieces?: number; receiptPricing?: FinishedReceiptPricing }
const rawBagDefault = (category: string) => category === 'virgin' ? '25' : category === 'recycled' ? '40' : '';
const today = () => new Date().toLocaleDateString('en-CA');
export function InventoryMovementModal({ direction, title, options, categories, initialCategory, onClose, onSave, finishedGoods = false, rawMaterials = false, rawDraft, onAddCosting, saveBlockedReason = '', saveNotice = 'Entries are saved to the shared backend. Wait for save confirmation.' }: {
  direction: 'IN' | 'OUT'; title: string; options: InventoryOption[]; categories: [string, string][];
  rawDraft?: RawReceiptDraft; onAddCosting?: (draft: RawReceiptDraft) => void;
  initialCategory: string; onClose: () => void; onSave: (entry: InventoryEntry) => void | Promise<void>; finishedGoods?: boolean; rawMaterials?: boolean; saveNotice?: string; saveBlockedReason?: string;
}) {
  const confirmSave = useConfirmSharedSave();
  const { canCreateRawMaterial, canCreateFinishedItem } = useInventory();
  const [creatingRaw, setCreatingRaw] = useState(false);
  const [creatingFinished, setCreatingFinished] = useState(false);
  const [sourceCategory, setSourceCategory] = useState<'' | 'LOCAL' | 'IMPORTED'>(rawDraft?.sourceCategory ?? '');
  const [selectedUnit, setSelectedUnit] = useState(rawDraft?.selectedUnit ?? '');
  const [costingId, setCostingId] = useState(rawDraft?.costingId ?? '');
  const [imported] = useSharedEntry<{ id: string; description: string }[]>('import-prices', []);
  const [local] = useSharedEntry<{ id: string; label: string }[]>('rm-prices', []);
  const importAccess = useSharedEntryAccess('import-prices');
  const localAccess = useSharedEntryAccess('rm-prices');
  const costingOptions = sourceCategory === 'IMPORTED'
    ? imported.map(row => ({ id: row.id, label: row.description })) : local;
  const [bags, setBags] = useState(rawDraft?.bags ?? ''), [kgPerBag, setKgPerBag] = useState(rawDraft?.kgPerBag ?? rawBagDefault(initialCategory));
  const [category, setCategory] = useState(rawDraft?.category ?? initialCategory);
  const [name, setName] = useState(rawDraft?.name ?? '');
  const [materialId, setMaterialId] = useState(rawDraft?.materialId ?? '');
  const [date, setDate] = useState(() => rawDraft?.date ?? today());
  const [quantity, setQuantity] = useState(rawDraft?.quantity ?? '');
  const [receiptUnit, setReceiptUnit] = useState<'kg' | 'carton'>('kg');
  const [cartons, setCartons] = useState('');
  const [kgPerCarton, setKgPerCarton] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [currency, setCurrency] = useState('UGX');
  const requestId=useRef(rawDraft?.requestId ?? crypto.randomUUID());
  const [reference, setReference] = useState(() => finishedGoods && direction === 'IN' ? `SIN-${requestId.current}` : rawDraft?.reference ?? '');
  const [remarks, setRemarks] = useState(rawDraft?.remarks ?? '');
  const [movementPurpose,setMovementPurpose]=useState<'transfer'|'waste'|'adjustment'>('transfer');
  const [customer, setCustomer] = useState('');
  const [pieces, setPieces] = useState('');
  const [error, setError] = useState('');
  const [saving,setSaving]=useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = creatingRaw ? () => setCreatingRaw(false) : creatingFinished ? () => setCreatingFinished(false) : onClose;
  const locked = useRef(false);
  const selected = options.find(option => option.id === materialId);
  const unit = selected?.unit.trim().toLowerCase();
  const canPriceReceipt = finishedGoods && direction === 'IN' && (unit === 'kg' || unit === 'ctn');
  const byCarton = canPriceReceipt && (unit === 'ctn' || receiptUnit === 'carton');
  const totalKg = byCarton ? Number((Number(cartons) * Number(kgPerCarton)).toFixed(6)) : Number(quantity);
  const canUseBags = rawMaterials && (!selected || unit === 'kg');
  const byBag = canUseBags && selectedUnit === 'bag';
  const bagKg = byBag ? rawBagKilograms(bags, kgPerBag) : null;
  const stockQuantity = byBag ? (bagKg ?? 0) : byCarton && unit === 'ctn' ? Number(cartons) : totalKg;
  const totalPrice = Number(unitPrice) * totalKg;
  const showPrice = canPriceReceipt && unitPrice !== '' && stockQuantity > 0 && Number.isFinite(totalPrice);
  const formatPrice = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 6 });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector<HTMLInputElement>('input')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') { event.preventDefault(); if(!locked.current)close.current(); }
      if (event.key === 'Tab') {
        const elements = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button, input, select, textarea') ?? []);
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (locked.current) return;
    if(saveBlockedReason){setError(saveBlockedReason);return;}
    if(finishedGoods&&!reference.trim()){setError('Enter a stock movement reference. Stock IN starts with an automatically generated receipt reference.');return;}
    if (rawMaterials && direction === 'IN' && !sourceCategory) { setError('Select Local or Imported.'); return; }
    if (rawMaterials && (!selectedUnit || (!byBag && selectedUnit !== selected?.unit))) { setError('Select the material’s inventory unit from Units.'); return; }
    if (byBag && bagKg === null) { setError('Enter a positive whole number of bags and kg per bag with up to six decimals.'); return; }
    if (!selected || !date || !Number.isFinite(stockQuantity) || stockQuantity <= 0) {
      setError(`Select a ${finishedGoods ? 'product' : 'material'}, a date and a quantity greater than zero.`); return;
    }
    if (byCarton && (!Number.isSafeInteger(Number(cartons)) || Number(cartons) <= 0 || !Number.isFinite(totalKg) || totalKg <= 0)) {
      setError('Enter a positive carton count and average kg per carton.'); return;
    }
    if (canPriceReceipt && (byCarton || unitPrice !== '') && (!showPrice || Number(unitPrice) < 0 || !/^[A-Z]{3}$/.test(currency))) {
      setError('Enter a valid price and a three-letter currency code.'); return;
    }
    const receiptPricing: FinishedReceiptPricing | undefined = showPrice ? {
      currency, unitPrice: Number(unitPrice), priceBasis: 'kg',
      ...(byCarton ? { cartons: Number(cartons), kgPerCarton: Number(kgPerCarton) } : {}),
    } : undefined;
    if (selected.openingDate && date < selected.openingDate) { setError(`The reference ledger begins on ${selected.openingDate}. Choose that date or later.`); return; }
    if (finishedGoods && direction === 'IN' && pieces !== '' && (!Number.isSafeInteger(Number(pieces)) || Number(pieces) <= 0)) { setError('Pieces must be a positive whole number or left unrecorded.'); return; }
    locked.current = true;
    setSaving(true);setError('');
    try {
      await onSave({ requestId:requestId.current,...(byBag ? { bagCount: Number(bags), kgPerBag } : {}),...(rawMaterials && direction === 'IN' && sourceCategory ? {sourceCategory, ...(costingId ? { costingId } : {})} : {}),movementPurpose: finishedGoods && direction==='OUT' ? movementPurpose : undefined, date, materialId, quantity: stockQuantity, receiptPricing, reference: reference.trim(), remarks: remarks.trim(), ...(finishedGoods ? { customer: customer.trim(), ...(direction === 'IN' && pieces !== '' ? { pieces: Number(pieces) } : {}) } : {}) });
      await confirmSave();
      onClose();
    } catch(e) { setError(e instanceof Error?e.message:'Unable to save. Reload the store before retrying.'); }
    finally {locked.current=false;setSaving(false);}
  };
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4" onMouseDown={event => { if (event.target === event.currentTarget&&!locked.current) close.current(); }}>
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="inventory-dialog-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-card bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-gray-200 p-5"><h2 id="inventory-dialog-title" className="text-lg font-semibold text-navy">{title} — Stock {direction}</h2><button data-button-icon disabled={saving} type="button" aria-label="Close" onClick={() => { if (!locked.current) close.current(); }}><X size={20} /></button></div>
      {creatingRaw ? <RawMaterialQuickCreate initialName={name} initialCategory={category as RawCategory} openingDate={date}
        onCancel={() => setCreatingRaw(false)} onBusyChange={busy => { locked.current = busy; setSaving(busy); }}
        onSaved={material => {
          if (material.category !== category && !kgPerBag) setKgPerBag(rawBagDefault(material.category));
          setCategory(material.category);
          setName(material.name);
          setMaterialId(material.id);
          setSelectedUnit(current => current === 'bag' && material.unit.toLowerCase() === 'kg' ? 'bag' : material.unit);
          setError('');
          setCreatingRaw(false);
        }} /> : creatingFinished ? <FinishedItemQuickCreate name={name} category={category} openingDate={date}
        onCancel={() => setCreatingFinished(false)} onBusyChange={busy => { locked.current = busy; setSaving(busy); }}
        onSaved={item => {
          setName(finishedGoodLabel(item));
          setMaterialId(item.id);
          setReceiptUnit(item.unit.toLowerCase() === 'ctn' ? 'carton' : 'kg');
          setCustomer(current => current || item.customer);
          setError('');
          setCreatingFinished(false);
        }} /> : <form onSubmit={submit} className="space-y-4 p-5">
        <fieldset disabled={saving} className="space-y-4">
        <p className="text-xs text-gray-500">{saveNotice}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-gray-600">Date<DateInput required value={date} min={selected?.openingDate} onValueChange={dateValue => setDate(dateValue)} className={`${ENTRY_INPUT} mt-1`} /></label>
          <label className="text-sm text-gray-600">{finishedGoods ? 'Category' : 'Material Category'}<select value={category} onChange={event => { setCategory(event.target.value); if (rawMaterials && direction === 'IN') setKgPerBag(rawBagDefault(event.target.value)); setSelectedUnit(''); setMaterialId(''); setName(''); setPieces(''); setCustomer(''); }} className={`${ENTRY_INPUT} mt-1`}>{categories.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        </div>
        {rawMaterials && direction === 'IN' && <label className="block text-sm text-gray-600">Source category<select required value={sourceCategory} onChange={e => { setSourceCategory(e.target.value as typeof sourceCategory); setCostingId(''); }} className={ENTRY_INPUT}><option value="">Select category</option><option value="LOCAL">Local</option><option value="IMPORTED">Imported</option></select></label>}
        {rawMaterials && direction === 'IN' && sourceCategory && <div className="space-y-2">
          <label className="block text-sm">Saved costing record<select value={costingId} onChange={event => setCostingId(event.target.value)} className={ENTRY_INPUT}>
            <option value="">Use manual receipt details</option>
            {costingOptions.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
          </select></label>
          {onAddCosting && (sourceCategory === 'IMPORTED' ? importAccess.writable : localAccess.writable) &&
            <button type="button" className="text-sm underline" onClick={() => onAddCosting({
              sourceCategory, category, selectedUnit, materialId, name, bags, kgPerBag, date, quantity, reference, remarks,
              requestId: requestId.current, costingId,
            })}>Add {sourceCategory === 'IMPORTED' ? 'Imported' : 'Local'} Material</button>}
        </div>}
        {rawMaterials && <RawMaterialUnitSelect value={selectedUnit} inventoryUnit={selected?.unit} allowBags={canUseBags} onChange={setSelectedUnit} />}
        <div><label htmlFor="inventory-material" className="mb-1 block text-sm text-gray-600">{finishedGoods ? 'Product / Variant' : 'Material / Grade'}</label><SearchSelect inputId="inventory-material" label={finishedGoods ? 'Product / Variant' : 'Material / Grade'} value={name} options={options.filter(option => option.category === category && (!byBag || option.unit.trim().toLowerCase() === 'kg')).map(option => ({ ...option, detail: option.detail ?? option.unit }))} onChange={value => { setName(value); setMaterialId(''); setPieces(''); setCustomer(''); if (finishedGoods && direction==='IN') { setCartons(''); setQuantity(''); setKgPerCarton(''); setUnitPrice(''); setCurrency('UGX'); } }} onSelect={option => { const record = options.find(item => item.id === option.id)!; setName(option.name); setMaterialId(option.id); if (rawMaterials) setSelectedUnit(current => current === 'bag' && record.unit.trim().toLowerCase() === 'kg' ? 'bag' : record.unit); setPieces(record.pieces == null ? '' : String(record.pieces)); setCustomer(record.customer ?? ''); if (finishedGoods && direction === 'IN') { setCartons(''); setQuantity(''); setReceiptUnit(record.unit.trim().toLowerCase()==='ctn'?'carton':'kg'); setKgPerCarton(record.receiptDefaults?.kgPerCarton == null ? '' : String(record.receiptDefaults.kgPerCarton)); setUnitPrice(record.receiptDefaults?.unitPrice == null ? '' : String(record.receiptDefaults.unitPrice)); setCurrency(record.receiptDefaults?.currency ?? 'UGX'); setError(''); } }} /></div>
        {rawMaterials && direction === 'IN' && canCreateRawMaterial && <button type="button" className="text-sm underline" onClick={() => setCreatingRaw(true)}>Add missing raw material</button>}
        {finishedGoods && direction === 'IN' && canCreateFinishedItem && <button type="button" className="text-sm underline" onClick={() => setCreatingFinished(true)}>Add missing finished item</button>}
        {finishedGoods && selected && <section aria-label="Full item details" className="rounded-card border bg-white p-3"><h3 className="text-sm font-medium text-gray-600">Selected item · full details</h3><p className="mt-1 whitespace-normal break-words text-sm font-semibold text-gray-900">{selected.name}</p></section>}
        {selected?.fields && <div className="grid gap-3 rounded-card bg-gray-50 p-3 sm:grid-cols-2">{selected.fields.map(([label, value]) => <div key={label} className="text-sm text-gray-600"><span className="block">{label}</span><span className="font-medium text-gray-900">{value}</span></div>)}</div>}
        {finishedGoods && <div><label className="block text-sm text-gray-600">Pieces<NumberInput min="1" step="1" readOnly={direction === 'OUT'} disabled={!selected} value={pieces} placeholder="Not recorded" onChange={event => setPieces(event.target.value)} className={`${ENTRY_INPUT} mt-1`} /></label><p className="mt-1 text-xs text-gray-500">Pieces per package, when applicable. Stock quantity remains in the selected unit.</p></div>}
        {selected && <p className="text-sm text-gray-500">{finishedGoods ? 'Current Stock' : 'Available'}: {selected.available === null ? 'Not recorded' : `${selected.available.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${selected.unit}`}</p>}
        {direction === 'OUT' && selected?.available != null && stockQuantity > selected.available && <p role="status" className="text-xs text-amber-700">Quantity exceeds the recorded balance.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {canPriceReceipt && unit === 'kg' && <label className="text-sm text-gray-600">Receive by<select className={`${ENTRY_INPUT} mt-1`} value={receiptUnit} onChange={event => { setReceiptUnit(event.target.value === 'carton' ? 'carton' : 'kg'); setUnitPrice(''); }}><option value="kg">Kilograms</option><option value="carton">Cartons</option></select></label>}
          {byBag ? <>
            <label className="text-sm text-gray-600">Number of bags<NumberInput className={ENTRY_INPUT} min="1" max="2147483647" step="1" required value={bags} onChange={e => setBags(e.target.value)} /></label>
            <label className="text-sm text-gray-600">kg per bag<NumberInput className={ENTRY_INPUT} min="0.000001" step="0.000001" required value={kgPerBag} onChange={e => setKgPerBag(e.target.value)} /></label>
            <p aria-live="polite" className="col-span-full rounded-card bg-emerald-50 p-3 text-sm text-emerald-900">{bagKg === null ? 'Enter bags and kg per bag to calculate total weight.' : bags + ' bags × ' + kgPerBag + ' kg = ' + formatPrice(bagKg) + ' kg total'}</p>
          </> : byCarton ? <>
            <label className="text-sm text-gray-600">Cartons<NumberInput className={`${ENTRY_INPUT} mt-1`} min="1" step="1" required value={cartons} onChange={event => setCartons(event.target.value)} /></label>
            <label className="text-sm text-gray-600">Average kg per carton<NumberInput className={`${ENTRY_INPUT} mt-1`} min="0.000001" step="any" required value={kgPerCarton} onChange={event => setKgPerCarton(event.target.value)} /></label>
          </> : <label className="text-sm text-gray-600">{rawMaterials ? (direction === 'IN' ? 'Stock IN quantity' : 'Stock OUT quantity') : canPriceReceipt ? 'Quantity (kg)' : 'Quantity'}<NumberInput required min="0.000001" step="any" value={quantity} onChange={event => setQuantity(event.target.value)} className={`${ENTRY_INPUT} mt-1`} /></label>}
          {canPriceReceipt && <>
            <label className="text-sm text-gray-600">Price per kg<NumberInput className={`${ENTRY_INPUT} mt-1`} min="0" step="any" required={byCarton} value={unitPrice} onChange={event => setUnitPrice(event.target.value)} /></label>
            <label className="text-sm text-gray-600">Currency<input className={`${ENTRY_INPUT} mt-1`} placeholder="e.g. UGX" maxLength={3} pattern="[A-Z]{3}" required={byCarton || unitPrice !== ''} value={currency} onChange={event => setCurrency(event.target.value.toUpperCase())} /></label>
          </>}
          {canPriceReceipt && totalKg > 0 && <p aria-live="polite" className="col-span-full rounded-card bg-emerald-50 p-3 text-sm text-emerald-900">
            <strong>{formatPrice(totalKg)} kg total</strong>{showPrice && <> · {currency} {formatPrice(Number(unitPrice))} per kg · {currency} {formatPrice(totalPrice)} total cost</>}
          </p>}
          {!rawMaterials && <label className="text-sm text-gray-600">Unit<input readOnly value={selected?.unit ?? ''} className={`${ENTRY_INPUT} mt-1 bg-gray-50`} /></label>}
        </div>
        {finishedGoods && direction === 'OUT' && <label className="block text-sm text-gray-600">Customer / Destination<input value={customer} onChange={event => setCustomer(event.target.value)} className={`${ENTRY_INPUT} mt-1`} /></label>}
        {finishedGoods&&direction==='OUT'&&<label className="block text-sm">Non-sales Stock OUT purpose<select className={ENTRY_INPUT} value={movementPurpose} onChange={e=>setMovementPurpose(e.target.value as typeof movementPurpose)}><option value="transfer">Transfer</option><option value="waste">Waste</option><option value="adjustment">Approved adjustment (Admin confirmation)</option></select><span className="text-xs">Customer sales must use confirmed Sales Order dispatch. Adjustments require Admin approval, reference and reason.</span></label>}
        <label className="block text-sm text-gray-600">Reference{finishedGoods ? ' *' : ''}<input required={finishedGoods} value={reference} onChange={event => setReference(event.target.value)} className={`${ENTRY_INPUT} mt-1`} /></label>
        <label className="block text-sm text-gray-600">Remarks<textarea value={remarks} onChange={event => setRemarks(event.target.value)} className={`${ENTRY_INPUT} mt-1`} /></label>
        {saveBlockedReason&&<p role="status" className="text-sm text-amber-800">{saveBlockedReason}</p>}{error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 flex-wrap max-w-full"><button type="button" onClick={onClose} className="rounded-card border border-gray-200 px-4 py-2 text-sm">Cancel</button><button type="submit" disabled={saving||!!saveBlockedReason} className="rounded-card bg-navy px-4 py-2 text-sm font-medium text-white">{saving?'Saving…':`Save Stock ${direction}`}</button></div>
        </fieldset>
      </form>}
    </div>
  </div>;
}

function RawMaterialUnitSelect({ value, inventoryUnit, allowBags = false, onChange }: { value: string; inventoryUnit?: string; allowBags?: boolean; onChange: (value: string) => void }) {
  const { units, loading, error, reload } = useUnits();
  const available = units.some(unit => unit.code === inventoryUnit);
  return <label className="block text-sm text-gray-600">Unit<select required disabled={loading && !inventoryUnit && !allowBags} value={value} onChange={e => onChange(e.target.value)} className={ENTRY_INPUT}><option value="">{loading ? 'Loading units…' : 'Select unit'}</option>{inventoryUnit && !available && <option value={inventoryUnit}>{inventoryUnit} (material’s saved unit)</option>}{allowBags && <><option value="bag">Bag</option>{!inventoryUnit && !units.some(unit => unit.code === 'kg') && <option value="kg">kg — Kilograms</option>}</>}{units.filter(unit => !allowBags || unit.code.toLowerCase() !== 'bag').map(unit => <option key={unit.id} value={unit.code} disabled={!!inventoryUnit && unit.code !== inventoryUnit}>{unit.code} — {unit.name}</option>)}</select><span className="text-xs">{allowBags ? 'Bags are converted to kg using the weight entered below.' : 'Materials use their configured inventory unit. Add missing units in Masters → Units.'}</span>{error && <span role="alert" className="block text-red-700">{error} <button type="button" onClick={reload}>Retry units</button></span>}</label>;
}
