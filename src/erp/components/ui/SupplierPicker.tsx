import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useConfirmSharedSave, useSharedEntry, useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import type { Supplier } from '@erp/types';
import { SupplierSelect } from './SupplierSelect';

type SupplierDetails = Pick<Supplier, 'name' | 'materialSupplied' | 'phone' | 'email' | 'address' | 'tin'>;
const blank = (): SupplierDetails => ({name:'', materialSupplied:'', phone:'', email:'', address:'', tin:''});
const input = 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-navy';

export function SupplierPicker({value,onChange,className,disabled,id}:{
  value:string;onChange:(supplier:Supplier|null)=>void;className?:string;disabled?:boolean;id:string;
}){
  const [suppliers,setSuppliers]=useSharedEntry<Supplier[]>('master-suppliers',[]);
  const {writable,loaded}=useSharedEntryAccess('master-suppliers');
  const confirmSave=useConfirmSharedSave();
  const [open,setOpen]=useState(false);
  const [details,setDetails]=useState<SupplierDetails>(blank);
  const [pendingSupplier,setPendingSupplier]=useState<Supplier|null>(null);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');

  async function save(event:FormEvent){
    event.preventDefault();
    if(saving||!writable)return;
    const next={...details,name:details.name.trim(),materialSupplied:details.materialSupplied.trim(),phone:details.phone.trim(),email:details.email?.trim()??'',address:details.address?.trim()??'',tin:details.tin?.trim()??''};
    if(!next.name){setError('Enter the supplier name.');return;}
    if(!pendingSupplier&&suppliers.some(supplier=>supplier.name.trim().toLowerCase()===next.name.toLowerCase())){setError('This supplier already exists. Select it from the dropdown.');return;}
    setError('');setSaving(true);
    try{
      const saved:Supplier=pendingSupplier??{id:`master-${crypto.randomUUID()}`,...next};
      if(!pendingSupplier){setSuppliers(current=>[...current,saved]);setPendingSupplier(saved);}
      await confirmSave();
      onChange(saved);
      setOpen(false);setDetails(blank());setPendingSupplier(null);
    }catch(cause){setError(cause instanceof Error?cause.message:'Unable to save supplier. Retry from the database save notice.');}
    finally{setSaving(false);}
  }

  return <>
    <div className="flex gap-2">
      <SupplierSelect id={id} className={className} required disabled={disabled} value={value} onChange={onChange}/>
      <button type="button" disabled={disabled||!writable} title={!loaded?'Loading supplier master':!writable?'Only an administrator can add suppliers':undefined} className="shrink-0 rounded-lg border border-navy px-3 py-2 text-sm font-medium text-navy disabled:opacity-50" onClick={()=>{setError('');setOpen(true);}}>+ Add supplier</button>
    </div>
    {open&&createPortal(<div className="fixed inset-0 z-[110] flex items-center justify-center bg-navy/40 p-4" role="presentation">
      <form onSubmit={event=>void save(event)} role="dialog" aria-modal="true" aria-label="Add supplier" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
        <h2 className="text-lg font-semibold text-navy">Add supplier</h2><p className="mb-4 text-sm text-slate-500">The supplier will be saved in Masters and selected for this purchase order.</p>
        <fieldset disabled={saving||!!pendingSupplier} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Supplier name *<input autoFocus required maxLength={200} className={input} value={details.name} onChange={event=>setDetails(current=>({...current,name:event.target.value}))}/></label>
          <label className="text-sm">Material supplied<input maxLength={200} className={input} value={details.materialSupplied} onChange={event=>setDetails(current=>({...current,materialSupplied:event.target.value}))}/></label>
          <label className="text-sm">Phone number<input type="tel" maxLength={200} className={input} value={details.phone} onChange={event=>setDetails(current=>({...current,phone:event.target.value}))}/></label>
          <label className="text-sm">Email<input type="email" maxLength={200} className={input} value={details.email} onChange={event=>setDetails(current=>({...current,email:event.target.value}))}/></label>
          <label className="text-sm">TIN number<input maxLength={100} className={input} value={details.tin} onChange={event=>setDetails(current=>({...current,tin:event.target.value}))}/></label>
          <label className="text-sm sm:col-span-2">Address<textarea rows={3} className={input} value={details.address} onChange={event=>setDetails(current=>({...current,address:event.target.value}))}/></label>
        </fieldset>
        {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={saving} className="rounded-lg border px-4 py-2 text-sm" onClick={()=>setOpen(false)}>Cancel</button><button disabled={saving} className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving?'Saving…':pendingSupplier?'Retry save':'Save supplier'}</button></div>
      </form>
    </div>,document.body)}
  </>;
}
