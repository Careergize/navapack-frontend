import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import { defaultCurrencyCodes, type CurrencyCode } from '@erp/lib/currencyCodes';

export function CurrencySelect({value,onChange,className,disabled,ariaLabel}:{
  value:string;onChange:(code:string)=>void;className?:string;disabled?:boolean;ariaLabel?:string;
}){
  const [codes]=useSharedEntry<CurrencyCode[]>('master-currencies',defaultCurrencyCodes);
  const available=codes.filter(row=>row.active);
  return <select aria-label={ariaLabel} required className={className} disabled={disabled} value={value} onChange={event=>onChange(event.target.value)}>
    {!value&&<option value="">Select currency</option>}
    {value&&!available.some(row=>row.code===value)&&<option value={value}>{value} (existing)</option>}
    {available.map(row=><option key={row.code} value={row.code}>{row.code} · {row.name}</option>)}
  </select>;
}
