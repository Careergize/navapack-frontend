import { NumberInput } from '@erp/components/ui/NumberInput';
import { SupplierSelect } from '@erp/components/ui/SupplierSelect';
import { DateInput } from '../../components/DateInput';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RawMaterialQuickCreate } from '@erp/components/ui/RawMaterialQuickCreate';
import { changeOrderStatus, datedProcurementMetrics, procurementEditPlan, procurementMaterials, purchaseUnits, stockQuantity, validatePlan, type OrderStatus, type PlannedDelivery, type ProcurementItem } from '@erp/lib/procurement';
import type { RawMaterial } from '@erp/lib/rawMaterialData';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';

import { today } from '@erp/lib/salesOrders';

const field='mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2';
const numberText=(n:number)=>Number.isFinite(n)?String(Number(n.toFixed(6))):'';
const display=(n:number|null)=>n===null?'Unknown':n.toLocaleString(undefined,{maximumFractionDigits:3});
const displayDate=(date:string|null|undefined)=>date?formatDisplayDate(date).replaceAll('/','-'):'Not available';

export function ProcurementPlanEditor({initial,items,date,demo,canCreateMaterial,onMaterialCreated,onSave,onClose}:{
  initial:ProcurementItem; items:ProcurementItem[];
  date:string; demo:boolean; canCreateMaterial:boolean; onMaterialCreated:(material:RawMaterial)=>void;
  onSave:(plan:ProcurementItem)=>Promise<void>; onClose:()=>void;
}){
  const [draft,setDraft]=useState(()=>procurementEditPlan(initial,today()));
  const [stock,setStock]=useState(()=>{const remaining=procurementEditPlan(initial,today()).stock;return remaining===null?'':String(remaining);});
  const [stockDate,setStockDate]=useState(()=>initial.asOfDate??today());
  const [daily,setDaily]=useState(numberText(initial.monthly/initial.days));
  const [monthly,setMonthly]=useState(String(initial.monthly));
  const [days,setDays]=useState(String(initial.days)),[lead,setLead]=useState(String(initial.lead));
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const [creatingMaterial,setCreatingMaterial]=useState(false);
  const creating=useRef(false),creatingBusy=useRef(false),materialDialog=useRef<HTMLDivElement>(null);
  creating.current=creatingMaterial;
  const basis=useRef<'daily'|'monthly'>('monthly');
  const dialog=useRef<HTMLDivElement>(null),locked=useRef(false),close=useRef(onClose);close.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';dialog.current?.querySelector<HTMLSelectElement>('select')?.focus();
    const keydown=(e:KeyboardEvent)=>{
      if(creating.current){
        if(e.key==='Escape'){e.preventDefault();if(!creatingBusy.current)setCreatingMaterial(false);}
        if(e.key==='Tab'){
          const controls=Array.from(materialDialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')??[]);
          const first=controls[0],last=controls.at(-1);
          if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
          else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
        }
        return;
      }
      if(e.key==='Escape'){e.preventDefault();if(!locked.current)close.current();}
      if(e.key==='Tab'){
        const controls=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')??[]);
        const first=controls[0],last=controls.at(-1);
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
      }
    };
    document.addEventListener('keydown',keydown);
    return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',keydown);previous?.focus();};
  },[]);
  useEffect(()=>{
    if(!creatingMaterial)return;
    const previous=document.activeElement as HTMLElement|null;
    materialDialog.current?.querySelector<HTMLInputElement>('input')?.focus();
    return()=>previous?.focus();
  },[creatingMaterial]);
  function selectMaterial(id:string,created?:ProcurementItem){
    const selected=created??items.find(p=>p.materialId===id);if(!selected)return;
    const item=procurementEditPlan(selected,today());
    setDraft(structuredClone(item));setMonthly(String(item.monthly));setDaily(numberText(item.monthly/item.days));
    setDays(String(item.days));setLead(String(item.lead));setStock(item.stock===null?'':String(item.stock));setStockDate(item.asOfDate??today());basis.current='monthly';setError('');
  }
  function editPurchase(index:number,changes:Partial<PlannedDelivery>){
    setDraft(current=>({...current,deliveries:current.deliveries.map((row,i)=>{
      if(i!==index)return row;
      const updated={...row,...changes};
      return {...updated,quantity:stockQuantity(updated.purchaseQuantity??updated.quantity,updated.purchaseUnit??current.unit,current.unit)};
    })}));
  }
  const monthlyValue=basis.current==='daily'?Number(daily)*Number(days):Number(monthly);
  const plan={...draft,stock:stock===''?null:Number(stock),asOfDate:stockDate,monthly:Number(monthlyValue.toFixed(6)),days:Number(days),lead:Number(lead)};
  let preview:ReturnType<typeof datedProcurementMetrics>|null=null;
  try{preview=datedProcurementMetrics(plan,date);}catch{/* Invalid edits are reported on save. */}
  async function submit(e:React.FormEvent){
    e.preventDefault();if(locked.current)return;setError('');
    try{
      validatePlan(plan);if(stockDate>today())throw new Error('Stock date cannot be in the future.');locked.current=true;setSaving(true);await onSave(plan);onClose();
    }catch(err){setError(err instanceof Error?err.message:'Unable to save this plan.');}
    finally{locked.current=false;setSaving(false);}
  }
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 p-4" onMouseDown={e=>{if(e.target===e.currentTarget&&!locked.current)onClose();}}>
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="procurement-plan-title" className="mx-auto my-6 max-w-3xl space-y-4 rounded-xl bg-white p-6">
      <h2 id="procurement-plan-title" className="text-xl font-semibold text-navy">Add / edit procurement plan</h2>
      <p className="text-sm text-gray-600">Select a material name and enter procurement stock and daily or monthly consumption here. The other value is calculated using consumption days per month.</p>
      <form onSubmit={submit}><fieldset disabled={saving} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">Raw material / grade<select required className={field} value={draft.materialId??''} onChange={e=>{if(e.target.value==='__add_material__')setCreatingMaterial(true);else selectMaterial(e.target.value);}}>
            <option value="" disabled>Select raw material</option>
            {items.map(p=><option key={p.id} value={p.materialId}>{p.name} ({p.unit})</option>)}
            {canCreateMaterial&&<option value="__add_material__">+ Add raw material…</option>}
          </select></label>
          <section aria-labelledby="procurement-stock-heading" className="rounded-lg border border-blue-200 bg-blue-50 p-4 sm:col-span-2">
            <h3 id="procurement-stock-heading" className="mb-3 font-semibold text-navy">Enter your procurement stock</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="procurement-stock" className="block font-medium text-gray-900">Stock in Store ({draft.unit})</label>
                <NumberInput id="procurement-stock" name="stock" aria-describedby="procurement-stock-help" min="0" step="0.000001" placeholder="Enter stock quantity" className={`${field} min-h-12 border-blue-400 text-lg text-gray-900`} value={stock} onChange={e=>setStock(e.target.value)}/>
                <p id="procurement-stock-help" className="mt-1 text-xs text-gray-600">New plans prefill from Raw Material for your review. Saved plans keep the stock you entered until you update it manually. Consumption figures never reduce this balance. Blank means unknown.</p>
              </div>
              <label className="block font-medium text-gray-900">Stock date<DateInput required max={today()} className={field} value={stockDate} onValueChange={dateValue => setStockDate(dateValue)}/></label>
            </div>
          </section>
          <label>Daily Consumption ({draft.unit})<NumberInput required min="0" step="0.000001" className={field} value={daily} onChange={e=>{basis.current='daily';setDaily(e.target.value);setMonthly(e.target.value===''?'':numberText(Number(e.target.value)*Number(days)));}}/></label>
          <label>Monthly Consumption ({draft.unit})<NumberInput required min="0" step="0.000001" className={field} value={monthly} onChange={e=>{basis.current='monthly';setMonthly(e.target.value);setDaily(e.target.value===''?'':numberText(Number(e.target.value)/Number(days)));}}/></label>
          <label>Consumption days per month<NumberInput required min="1" max="31" step="1" className={field} value={days} onChange={e=>{setDays(e.target.value);if(basis.current==='daily')setMonthly(numberText(Number(daily)*Number(e.target.value)));else setDaily(numberText(Number(monthly)/Number(e.target.value)));}}/></label>
          <label>Remaining stock on {date}<input readOnly className={`${field} bg-gray-50`} value={display(preview?.stock??null)}/></label>
          <label>Number of days covered<input readOnly className={`${field} bg-gray-50`} value={preview?.coverage===null||!preview?'Not available':display(preview.coverage)}/></label>
          <label>Stock until<input readOnly className={`${field} bg-gray-50`} value={displayDate(preview?.stockUpto)}/></label>
          <label>Next Order Cycle (days)<NumberInput required min="0" max="3650" step="1" className={field} value={lead} onChange={e=>setLead(e.target.value)}/><span className="text-xs text-gray-500">75 days each cycle by default.</span></label>
          <label>Suggested order by<input readOnly className={`${field} bg-gray-50`} value={displayDate(preview?.reorder)}/></label>
          <label>Order status<select className={field} value={draft.orderStatus??'automatic'} onChange={e=>setDraft(changeOrderStatus(draft,e.target.value as OrderStatus,today()))}>
            <option value="automatic">Automatic stock status</option><option value="ordered">Ordered</option><option value="arrived">Arrived</option>
          </select></label>
          {draft.orderStatus&&draft.orderStatus!=='automatic'&&<>
            <label>Ordered on{draft.orderStatus==='arrived'?' (optional)':''}<DateInput className={field} required={draft.orderStatus==='ordered'} max={today()} value={draft.orderedOn??''} onValueChange={value=>setDraft({...draft,orderedOn:value||null})}/></label>
            {draft.orderStatus==='arrived'&&<label>Arrived on<DateInput required className={field} min={draft.orderedOn??undefined} max={today()} value={draft.arrivedOn??''} onValueChange={value=>setDraft({...draft,arrivedOn:value||null})}/></label>}
          </>}
          <label>Next cycle date<input readOnly className={`${field} bg-gray-50`} value={displayDate(preview?.nextCycle)}/></label>
          <label className="sm:col-span-2">Comment<textarea className={field} maxLength={5000} rows={2} value={draft.comment} onChange={e=>setDraft({...draft,comment:e.target.value})}/></label>
        </div>
        <p className="rounded bg-sky-50 p-3 text-sm text-sky-900">Daily and monthly consumption are planning estimates only. Coverage = entered stock / daily consumption. Estimated availability starts from the stock date. Stock stays as entered until you manually update it; saving this plan does not change Raw Material or finished-goods Stock.</p>
        <h3 className="font-semibold">Purchase details</h3>
        <p className="text-sm text-gray-600">Record each planned purchase. For materials stocked in kg, enter the order in kg or metric tonnes (MT). One MT equals 1,000 kg.</p>
        {draft.deliveries.map((d,i)=><div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2" key={d.id}>
          <label className="text-sm">Supplier<SupplierSelect required className={field} value={d.supplier} onChange={supplier=>editPurchase(i,{supplier:supplier?.name??''})}/></label>
          <label className="text-sm">Purchase reference<input className={field} maxLength={150} value={d.reference??''} onChange={e=>editPurchase(i,{reference:e.target.value})}/></label>
          <label className="text-sm">Purchase quantity<NumberInput required className={field} min="0.000001" step="0.000001" value={d.purchaseQuantity??d.quantity} onChange={e=>editPurchase(i,{purchaseQuantity:Number(e.target.value)})}/></label>
          <label className="text-sm">Purchase unit<select className={field} value={d.purchaseUnit??draft.unit} onChange={e=>editPurchase(i,{purchaseUnit:e.target.value,purchaseQuantity:Number((d.quantity/(e.target.value==='MT'?1000:1)).toFixed(6))})}>{purchaseUnits(draft.unit).map(unit=><option key={unit} value={unit}>{unit==='MT'?'Metric tonnes (MT)':unit}</option>)}</select></label>
          <label className="text-sm">Expected arrival<DateInput required className={field} value={d.date} onValueChange={value=>editPurchase(i,{date:value})}/></label>
          <div className="self-end text-sm text-gray-600">Planned receipt: {display(d.quantity)} {draft.unit}</div>
          <button type="button" className="justify-self-start text-sm text-red-700 underline" onClick={()=>setDraft({...draft,deliveries:draft.deliveries.filter(x=>x.id!==d.id)})}>Remove purchase</button>
        </div>)}
        <button type="button" className="rounded border border-navy px-3 py-2 text-navy" onClick={()=>setDraft({...draft,deliveries:[...draft.deliveries,{id:crypto.randomUUID(),supplier:'',date:'',quantity:0,purchaseQuantity:0,purchaseUnit:draft.unit,reference:''}]})}>Add purchase details</button>
        {error&&<p role="alert" className="text-red-700">{error}</p>}
        <div className="flex justify-end gap-3 flex-wrap max-w-full"><button type="button" className="rounded border px-4 py-2" onClick={onClose}>Cancel</button><button type="submit" className="rounded bg-navy px-4 py-2 text-white">{saving?'Saving...':demo?'Apply to demo session':'Save procurement plan'}</button></div>
      </fieldset></form>
    </div>
    {creatingMaterial&&createPortal(<div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4">
      <div ref={materialDialog} role="dialog" aria-modal="true" aria-label="Add raw material" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl">
        <RawMaterialQuickCreate openingDate={today()} onBusyChange={busy=>{creatingBusy.current=busy;}} onCancel={()=>setCreatingMaterial(false)}
          onSaved={material=>{
            onMaterialCreated(material);
            const selected=procurementMaterials([{...material,currentStock:material.currentStock??material.openingStock}])[0];
            selectMaterial(material.id,selected);
            setCreatingMaterial(false);
          }}/>
      </div>
    </div>,document.body)}
  </div>;
}
