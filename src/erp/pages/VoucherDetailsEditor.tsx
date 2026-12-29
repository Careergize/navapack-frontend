import { useState } from 'react';
import { PrimeDialog } from './PrimeDialog';

export type VoucherDetails=Record<string,Record<string,string>>;
type Field={key:string;label:string;date?:boolean;multiline?:boolean};
const fields:Record<string,Field[]>={
  dispatch:[{key:'deliveryNote',label:'Delivery Note'},{key:'dispatchedThrough',label:'Dispatched through'},{key:'carrier',label:'Carrier / transporter'},{key:'destination',label:'Destination'},{key:'trackingNumber',label:'Tracking / document number'},{key:'terms',label:'Terms of delivery'}],
  export:[{key:'placeOfReceipt',label:'Place of receipt by shipper'},{key:'vessel',label:'Vessel / flight no.'},{key:'port',label:'Port of loading'},
    {key:'portOfDischarge',label:'Port of discharge'},{key:'country',label:'Country to'},{key:'billOfEntry',label:'Bill of entry no.'},
    {key:'date',label:'Date',date:true},{key:'portCode',label:'Port code'},{key:'shippingReference',label:'Shipping reference'}],
  order:[{key:'number',label:'Order number'},{key:'date',label:'Order date',date:true},{key:'terms',label:'Terms of payment'}],
  party:[{key:'name',label:'Name'},{key:'address',label:'Mailing address',multiline:true},{key:'country',label:'Country'},{key:'taxRegistration',label:'Tax registration'}],
  consignee:[{key:'name',label:'Name'},{key:'address',label:'Mailing address',multiline:true},{key:'country',label:'Country'},{key:'taxRegistration',label:'Tax registration'}],
  reference:[{key:'number',label:'Reference number'},{key:'date',label:'Reference date',date:true}],
  bank:[{key:'bankName',label:'Bank name'},{key:'instrumentNumber',label:'Instrument number'},{key:'date',label:'Instrument date',date:true},{key:'transactionType',label:'Transaction type'}],
};
const labels:Record<string,string>={dispatch:'Dispatch Details',export:'Export Details',order:'Order Details',party:'Party Details',consignee:'Consignee Details',reference:'Reference No. & Date',bank:'Bank Details',narration:'Voucher Narration',number:'Voucher No. Details',effective:'Effective Date'};
export function VoucherDetailsEditor({kind,value,party,narration,number,effectiveDate,date,onEffectiveDate,onNarration,onNumber,onSave,onClose}:{
  kind:string;value:VoucherDetails;party?:{name:string;address?:string;country?:string;taxRegistration?:string};
  narration:string;number:string;effectiveDate:string;date:string;onEffectiveDate:(s:string)=>void;onNarration:(s:string)=>void;onNumber:(s:string)=>void;onSave:(v:VoucherDetails)=>void;onClose:()=>void;
}){
  const [draft,setDraft]=useState<VoucherDetails>(()=>JSON.parse(JSON.stringify(value)) as VoucherDetails);
  const [section,setSection]=useState(''),[search,setSearch]=useState(''),[showMore,setShowMore]=useState(false);
  const trade=['invoice','bill','credit-note','debit-note'].includes(kind);
  const sections=trade?['dispatch',...(showMore?['effective']:[]),'export','narration','order','party','consignee','reference','number']:
    ['export',...(showMore?['effective','bank']:[]),'narration','reference','number'];
  const select=(key:string)=>{
    if(key==='party'&&!draft.party&&party)setDraft(d=>({...d,party:{name:party.name,address:party.address||'',country:party.country||'',taxRegistration:party.taxRegistration||''}}));
    setSection(key);
  };
  const update=(key:string,v:string)=>setDraft(d=>({...d,[section]:{...d[section],[key]:v}}));
  return <PrimeDialog compact title={section?labels[section]:'More Details'} onClose={onClose}>
    {!section?<><label>Additional Details <input autoFocus value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <div className="prime-voucher-detail-list"><button type="button" onClick={()=>setShowMore(v=>!v)}>{showMore?'Show Less':'Show More'}</button>
        {sections.filter(k=>labels[k].toLowerCase().includes(search.toLowerCase())).map(k=><button type="button" key={k} onClick={()=>select(k)}>{labels[k]}</button>)}</div>
      <button type="button" onClick={()=>{onSave(draft);onClose();}}>Accept</button></>:
      <form onSubmit={e=>{e.preventDefault();setSection('');}}>
        {section==='narration'?<label>Narration<textarea value={narration} onChange={e=>onNarration(e.target.value)}/></label>:
          section==='number'?<label>Manual voucher number<input value={number} onChange={e=>onNumber(e.target.value)}/></label>:
          section==='effective'?<label>Voucher effective date<input type="date" required value={effectiveDate||date} onChange={e=>onEffectiveDate(e.target.value)}/></label>:
          fields[section].map(f=><label key={f.key}>{f.label}{f.multiline?<textarea value={draft[section]?.[f.key]||''} onChange={e=>update(f.key,e.target.value)}/>:
            <input type={f.date?'date':'text'} maxLength={1000} value={draft[section]?.[f.key]||''} onChange={e=>update(f.key,e.target.value)}/>}</label>)}
        <button type="submit">Accept details</button><button type="button" onClick={()=>setSection('')}>Back</button>
      </form>}
  </PrimeDialog>;
}
