import { useState } from 'react';
import { FormInput } from '../../components/DateInput';
import { advancePrimeField, retreatPrimeField } from '@erp/lib/primeEntryNavigation';
import { PrimeDialog } from './PrimeDialog';

export function TradeBillwiseDialog({party,date,amount,value,onAccept,onBack}:{
  party:string;date:string;amount:number;value?:Record<string,string>;
  onAccept:(value:Record<string,string>)=>void;onBack:()=>void;
}) {
  const [draft,setDraft]=useState({mode:'new-ref',name:'',dueDate:date,...value});
  const [quit,setQuit]=useState(false);
  return <PrimeDialog compact focusFirstField title={'Bill-wise Details for: '+party} onClose={()=>setQuit(true)}>
    {quit?<div role="alertdialog"><p>Quit?</p><button type="button" onClick={onBack}>Yes</button><button type="button" onClick={()=>setQuit(false)}>No</button></div>:
      <div className="gold-voucher-detail-grid prime-voucher-fields-dialog" onKeyDown={e=>{
        if(!(e.target instanceof HTMLElement))return;
        if(e.key==='ArrowUp'&&retreatPrimeField(e.target)){e.preventDefault();return;}
        if(e.key==='Enter'&&!e.target.matches('button')){e.preventDefault();if(!advancePrimeField(e.target))onAccept(draft);}
      }}>
        <label>Type of Ref<select value={draft.mode} onChange={e=>setDraft(d=>({...d,mode:e.target.value}))}>
          <option value="new-ref">New Ref</option><option value="on-account">On Account</option>
        </select></label>
        {draft.mode==='new-ref'&&<><label>Name<FormInput value={draft.name} onValueChange={name=>setDraft(d=>({...d,name}))}/></label>
          <label>Due Date<FormInput type="date" value={draft.dueDate} onValueChange={dueDate=>setDraft(d=>({...d,dueDate}))}/></label></>}
        <p>Amount {amount.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</p>
        <button type="button" onClick={()=>onAccept(draft)}>Accept details</button>
      </div>}
  </PrimeDialog>;
}
