import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import type { Supplier } from '@erp/types';

export function SupplierSelect({value,onChange,className,required,disabled,id}:{
  value:string;onChange:(supplier:Supplier|null)=>void;className?:string;required?:boolean;disabled?:boolean;id?:string;
}){
  const [suppliers]=useSharedEntry<Supplier[]>('master-suppliers',[]);
  return <select id={id} className={className} required={required} disabled={disabled} value={value}
    onChange={event=>onChange(suppliers.find(row=>row.name===event.target.value)??null)}>
    <option value="">Select supplier</option>
    {value&&!suppliers.some(row=>row.name===value)&&<option value={value}>{value} (saved entry)</option>}
    {suppliers.map(row=><option key={row.id} value={row.name}>{row.name}</option>)}
  </select>;
}
