import { useState } from 'react';
import { PrimeDialog } from './PrimeDialog';

export type VoucherSettings = {
  debitCredit: boolean; supplierReference: boolean; warnNegativeCash: boolean;
  showBills: boolean; finalBillBalance: boolean; skipDate: boolean;
  showBalances: boolean; balancesOnDate: boolean; showBillwise: boolean;
  warnLongNumber: boolean; stripe: boolean; extraFields:boolean;
  promptDispatch: boolean;
  promptPartyDetails: boolean;
  itemInvoice: boolean;
};

const defaults: VoucherSettings = {
  debitCredit:false, supplierReference:true, warnNegativeCash:true,
  showBills:true, finalBillBalance:true, skipDate:true, showBalances:true,
  balancesOnDate:false, showBillwise:true, warnLongNumber:true, stripe:false, extraFields:false,
  promptDispatch:true,
  promptPartyDetails:true,
  itemInvoice:false,
};
const key = (company:number) => 'navapack-voucher-settings:' + company;
export function readVoucherSettings(company:number):VoucherSettings {
  try { return {...defaults,...JSON.parse(localStorage.getItem(key(company)) || '{}')}; }
  catch { return {...defaults}; }
}
export function saveVoucherSettings(company:number, settings:VoucherSettings) {
  try { localStorage.setItem(key(company),JSON.stringify(settings)); } catch { /* Storage may be unavailable. */ }
}

const general: [keyof VoucherSettings,string,boolean?][] = [
  ['debitCredit','Use Cr/Dr instead of To/By during voucher entry'],
  ['supplierReference','Provide Supplier Inv/Ref No. and Date'],
  ['warnNegativeCash','Warn on negative Cash Balance'],
  ['showBills','Show list of Bills for selection'],
  ['finalBillBalance','Show outstanding balance for each Bill',true],
];
const more: [keyof VoucherSettings,string,boolean?][] = [
  ['promptDispatch','Prompt for dispatch / receipt details on sales and purchases'],
  ['promptPartyDetails','Prompt for party details on sales and purchases'],
  ['itemInvoice','Use item invoice mode by default for sales and purchases'],
  ['skipDate','Skip the Date field during voucher creation'],
  ['showBalances','Show Current Balance of Ledgers'],
  ['balancesOnDate','Show Balances as on Voucher date',true],
  ['showBillwise','Show Bill-wise Details'],
  ['extraFields','Show additional voucher fields'],
  ['warnLongNumber','Warn when Voucher No. exceeds 16 characters'],
  ['stripe','Enable Stripe View'],
];
export function VoucherConfiguration({value,onSave,onClose}:{value:VoucherSettings;onSave:(v:VoucherSettings)=>void;onClose:()=>void}) {
  const [draft,setDraft]=useState(value),[expanded,setExpanded]=useState(false);
  const row=([field,label,indent]:[keyof VoucherSettings,string,boolean?])=>
    <label key={field} className={'prime-config-row'+(indent?' prime-config-indent':'')}>
      <span>{label}</span><input type="checkbox" checked={draft[field]}
        disabled={(field==='finalBillBalance'&&!draft.showBills)||(field==='balancesOnDate'&&!draft.showBalances)}
        onChange={e=>setDraft(d=>({...d,[field]:e.target.checked}))}/>
    </label>;
  return <PrimeDialog title="Voucher Configuration" onClose={onClose}>
    <div className="prime-voucher-config">
      <label className="prime-config-row"><span>Show more configurations</span>
        <input type="checkbox" checked={expanded} onChange={e=>setExpanded(e.target.checked)}/></label>
      <h3>General Details</h3>{general.map(row)}{expanded&&more.map(row)}
      <footer><button type="button" onClick={()=>{onSave(draft);onClose();}}>Accept</button>
        <button type="button" onClick={onClose}>Cancel</button></footer>
    </div>
  </PrimeDialog>;
}
