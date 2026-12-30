import { Link } from 'react-router-dom';
import { NumberInput } from '@erp/components/ui/NumberInput';
import { FinishedMovementCorrection } from './FinishedMovementCorrection';
import { useInventory } from '@erp/context/InventoryContext';
import { useSharedEntriesPending } from '@erp/context/SharedEntriesContext';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { DateInput } from '../../../components/DateInput';
import { api } from '@erp/lib/api';
import { inventoryError } from '@erp/lib/rawInventoryApi';
import { useUnits } from '@erp/lib/unitsApi';
import { useRefreshSharedEntry } from '@erp/context/SharedEntriesContext';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';

type Product = { itemDetails:string; category:string; subgroup:string; customer:string; size:string; brand:string; packingSize:string; unit:string; totalKg?:string|number|null; quotationSource?: { quotationId:string }; openingStock:string|number|null; openingDate:string };
type Settings = { averageWeight:string|number; unitPrice:string|number; marginPercent:string|number; vatApplicable:boolean; ledApplicable:boolean };
type Loaded = { product:Product; settings:Partial<Settings>; token:string; canEditStock:boolean };
type Calculated = { quantity:string|null; totalKG:string|null; pricePerKG:string|null; withoutVAT:string|null; led:string|null; margin:string|null; cop:string|null; totalCOP:string|null };

export function EditFinishedGoodModal({id,categories,calculated,onClose,onSaved}:{id:string;categories:Record<string,string>;calculated?:Calculated;onClose:()=>void;onSaved:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null), titleId = useId();
  const {units,error:unitsError} = useUnits();
  const refreshShared = useRefreshSharedEntry();
  const { finishedMovements } = useInventory();
  const pending = useSharedEntriesPending();
  const [editingMovement, setEditingMovement] = useState(false);
  const [movementNotice, setMovementNotice] = useState('');
  const [loaded,setLoaded] = useState<Loaded>(), [product,setProduct] = useState<Product>(), [settings,setSettings] = useState<Settings>();
  const [error,setError] = useState(''), [loading,setLoading] = useState(true), [saving,setSaving] = useState(false), [retry,setRetry] = useState(0);
  useEffect(()=>{dialog.current?.showModal();return()=>dialog.current?.close();},[]);
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setError('');
    void api.get<Loaded>(`/finished-stock/items/${encodeURIComponent(id)}/`,{signal:controller.signal}).then(({data})=>{
      if(controller.signal.aborted)return;
      setLoaded(data);setProduct(data.product);setSettings({averageWeight:data.product.unit.toLowerCase()==='kg'?1:data.settings.averageWeight??'',unitPrice:data.settings.unitPrice??'',marginPercent:data.settings.marginPercent??'',vatApplicable:data.settings.vatApplicable??true,ledApplicable:data.settings.ledApplicable??false});
    }).catch(cause=>{if(!controller.signal.aborted)setError(inventoryError(cause));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[id,retry]);
  const close=()=>{if(!saving)onClose();};
  const submit=async(event:FormEvent)=>{
    event.preventDefault();if(!product||!settings||!loaded||saving)return;setSaving(true);setError('');
    try {
      const fields={itemDetails:product.itemDetails,category:product.category,subgroup:product.subgroup,customer:product.customer,size:product.size,brand:product.brand,packingSize:product.packingSize,unit:product.unit,openingStock:product.openingStock===''?null:product.openingStock,openingDate:product.openingDate,totalKg:product.totalKg===''?null:product.totalKg};
      await api.put(`/finished-stock/items/${encodeURIComponent(id)}/`,{token:loaded.token,product:fields,settings:{...settings,averageWeight:product.unit.toLowerCase()==='kg'?1:settings.averageWeight===''?null:settings.averageWeight,unitPrice:settings.unitPrice===''?null:settings.unitPrice,marginPercent:settings.marginPercent===''?null:settings.marginPercent}});
      // Reload supporting records before returning to the refreshed stock table.
      try { await refreshShared('finished-cop-settings'); } catch { /* Reopening Edit always loads saved values directly. */ }
      onSaved();
    } catch(cause) {setError(inventoryError(cause));} finally {setSaving(false);}
  };
  const field=(label:string,key:'itemDetails'|'subgroup'|'customer'|'size'|'brand'|'packingSize',maxLength:number)=><label>{label}<input className={ENTRY_INPUT} required={key==='itemDetails'} maxLength={maxLength} readOnly={!loaded?.canEditStock} value={product?.[key]??''} onChange={e=>setProduct(p=>p?{...p,[key]:e.target.value}:p)}/></label>;
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={e=>{e.preventDefault();close();}} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto rounded-card bg-white p-6 text-ink shadow-xl backdrop:bg-black/40">
    <header className="mb-4 flex items-center justify-between gap-3"><h2 id={titleId} className="text-xl font-semibold text-navy">Edit finished good</h2><button type="button" disabled={saving} onClick={close} className="rounded border px-3 py-2">Close</button></header>
    {loading&&<p role="status">Loading saved item details…</p>}
    {error&&<p role="alert" className="mb-4 text-red-700">{error}</p>}
    {!loading&&!loaded&&<button type="button" className="underline" onClick={()=>setRetry(n=>n+1)}>Retry loading item</button>}
    {!loading&&product&&settings&&loaded&&<form onSubmit={e=>void submit(e)} className="space-y-5">
      <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><legend className="mb-3 font-semibold">Item and opening stock</legend>
        {field('Customer','customer',200)}{field('Item details','itemDetails',250)}
        <label>Category<select className={ENTRY_INPUT} disabled={!loaded.canEditStock} value={product.category} onChange={e=>setProduct({...product,category:e.target.value})}>{Object.entries({...categories,[product.category]:categories[product.category]??product.category}).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        {field('Stock group','subgroup',200)}{field('Size','size',100)}{field('Brand','brand',100)}{field('Packing size','packingSize',100)}
        <label>Unit<select className={ENTRY_INPUT} disabled={!loaded.canEditStock} value={product.unit} onChange={e=>{setProduct({...product,unit:e.target.value});if(e.target.value.toLowerCase()==='kg')setSettings({...settings,averageWeight:1});}}>{!units.some(u=>u.code===product.unit)&&<option value={product.unit}>{product.unit}</option>}{units.map(unit=><option key={unit.id} value={unit.code}>{unit.code} · {unit.name}</option>)}</select></label>
        <label>Reference total weight (kg)<NumberInput className={ENTRY_INPUT} min="0" step="0.000001" readOnly={!loaded.canEditStock}
          value={product.totalKg??''} onChange={event=>setProduct({...product,totalKg:event.target.value})}/></label>
        <label>Opening stock (O/S)<NumberInput className={ENTRY_INPUT} min="0" step="0.000001" readOnly={!loaded.canEditStock} value={product.openingStock??''} onChange={e=>setProduct({...product,openingStock:e.target.value})} placeholder="Not recorded"/></label>
        <label>O/S on · opening date<DateInput className={ENTRY_INPUT} required readOnly={!loaded.canEditStock} value={product.openingDate} onValueChange={openingDate=>setProduct({...product,openingDate})}/></label>
      </fieldset>
      {product.quotationSource && <Link className="underline" to={`/quotations/${product.quotationSource.quotationId}`}>Source quotation</Link>}
      {!loaded.canEditStock&&<p className="text-sm">An administrator can edit item fields and opening balances. You can update the costing inputs below.</p>}
      <p className="text-xs text-gray-500">Units already used in stock or orders must keep their existing unit. Create a separate variant to use a different unit.</p>{unitsError&&<p role="alert" className="text-sm text-amber-800">{unitsError}</p>}
      <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><legend className="mb-3 font-semibold">Pricing and calculation inputs</legend>{(['averageWeight','unitPrice','marginPercent'] as const).map((key,index)=><label key={key}>{['Average unit weight (kg)','Selling price / unit (UGX)','Margin (%)'][index]}<NumberInput className={ENTRY_INPUT} min={key==='averageWeight'?'0.000001':'0'} max={key==='marginPercent'?100:undefined} step="any" readOnly={key==='averageWeight'&&product.unit.toLowerCase()==='kg'} value={settings[key]} onChange={e=>setSettings({...settings,[key]:e.target.value})}/></label>)}<label><input type="checkbox" checked={settings.vatApplicable} onChange={e=>setSettings({...settings,vatApplicable:e.target.checked})}/> Price includes VAT (18%)</label><label><input type="checkbox" checked={settings.ledApplicable} onChange={e=>setSettings({...settings,ledApplicable:e.target.checked})}/> Apply LED</label></fieldset>
      <section className="rounded border bg-gray-50 p-4"><h3 className="font-medium">Calculated values · recalculate after saving</h3><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{([['quantity','Stock quantity'],['totalKG','Total kg'],['pricePerKG','Price / kg'],['withoutVAT','Without VAT'],['led','LED'],['margin','Margin'],['cop','COP / unit'],['totalCOP','Total COP']] as const).map(([key,label])=><label key={key} className="text-sm">{label}<input readOnly className={ENTRY_INPUT} value={calculated?.[key]??''} placeholder="Not calculated"/></label>)}</div><p className="mt-3 text-xs">These values come from stock movements and the calculation inputs. USD rate comes from Masters.</p></section>
      <footer className="flex justify-end gap-3"><button type="button" disabled={saving} onClick={close} className="rounded border px-4 py-2">Cancel</button><button disabled={saving} className="rounded bg-navy px-4 py-2 text-white">{saving?'Saving…':'Save changes'}</button></footer>
    </form>}
    {loaded && <section className="mt-5 space-y-2 border-t pt-4">
      <h3 className="font-semibold">Stock IN / OUT</h3>
      {movementNotice && <p role="status" className="text-sm">{movementNotice}</p>}
      <button type="button" disabled={saving || pending} className="rounded border px-3 py-2"
        onClick={() => setEditingMovement(true)}>Review and correct movements</button>
    </section>}
    {editingMovement && <FinishedMovementCorrection productId={id} label={loaded?.product.itemDetails ?? id}
      movements={finishedMovements.filter(movement => movement.productId === id)
        .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))}
      onClose={() => setEditingMovement(false)}
      onSaved={() => {
        setEditingMovement(false);
        void refreshShared('inventory-ledger').then(
          () => setMovementNotice('Stock movement corrected.'),
          () => setMovementNotice('Stock movement saved. Reopen Finished Goods to refresh the balances.'),
        );
      }} />}
  </dialog>;
}
