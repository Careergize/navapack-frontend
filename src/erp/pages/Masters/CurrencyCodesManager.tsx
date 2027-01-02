import { useState, type FormEvent } from 'react';
import { useConfirmSharedSave, useSharedEntry, useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import { defaultCurrencyCodes, type CurrencyCode } from '@erp/lib/currencyCodes';

const input='w-full rounded border border-gray-300 bg-white px-3 py-2';
export function CurrencyCodesManager(){
  const [codes,setCodes]=useSharedEntry<CurrencyCode[]>('master-currencies',defaultCurrencyCodes);
  const access=useSharedEntryAccess('master-currencies');
  const confirm=useConfirmSharedSave();
  const [code,setCode]=useState(''),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  async function add(event:FormEvent){
    event.preventDefault();
    const next=code.trim().toUpperCase(),label=name.trim();
    if(!/^[A-Z]{3}$/.test(next)||!label||codes.some(row=>row.code===next)){setError('Enter a unique three-letter currency code and name.');return;}
    setBusy(true);setError('');setNotice('');
    try{setCodes(rows=>[...rows,{code:next,name:label,active:true}]);await confirm();setCode('');setName('');setNotice(`${next} saved.`);}
    catch(cause){setError(cause instanceof Error?cause.message:'Could not save currency.');}
    finally{setBusy(false);}
  }
  async function toggle(row:CurrencyCode){
    setBusy(true);setError('');setNotice('');
    try{setCodes(rows=>rows.map(item=>item.code===row.code?{...item,active:!item.active}:item));await confirm();}
    catch(cause){setError(cause instanceof Error?cause.message:'Could not update currency.');}
    finally{setBusy(false);}
  }
  return <section className="space-y-4"><h2 className="text-xl font-semibold text-navy">Currency codes</h2>
    <p className="text-sm text-gray-600">UGX and USD are available by default. Add codes here for new transactions.</p>
    <form onSubmit={event=>void add(event)} className="flex flex-wrap items-end gap-3">
      <label>Code<input required maxLength={3} pattern="[A-Z]{3}" className={input} value={code} disabled={!access.writable||busy} onChange={event=>setCode(event.target.value.toUpperCase())} placeholder="EUR"/></label>
      <label>Name<input required maxLength={100} className={input} value={name} disabled={!access.writable||busy} onChange={event=>setName(event.target.value)} placeholder="Euro"/></label>
      <button disabled={!access.writable||busy} className="rounded bg-navy px-4 py-2 text-white">Add currency</button>
    </form>
    {(error||access.error)&&<p role="alert" className="text-red-700">{error||access.error}</p>}
    {notice&&<p role="status" className="text-green-700">{notice}</p>}
    <table className="w-full text-left text-sm"><thead><tr><th className="p-2">Code</th><th className="p-2">Currency</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead>
      <tbody>{codes.map(row=><tr key={row.code} className="border-t"><td className="p-2 font-semibold">{row.code}</td><td className="p-2">{row.name}</td><td className="p-2">{row.active?'Active':'Inactive'}</td><td className="p-2">{!['UGX','USD'].includes(row.code)&&<button className="underline" disabled={!access.writable||busy} onClick={()=>void toggle(row)}>{row.active?'Deactivate':'Activate'}</button>}</td></tr>)}</tbody>
    </table>
  </section>;
}
