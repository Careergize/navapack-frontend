import { useEffect, useRef, useState } from 'react';
import { PrimeDialog } from './PrimeDialog';
import { PRIME_MASTER_OPTIONS } from '@erp/lib/primeNavigation';
import './finance-prime.css';

export type Destination={label:string;section:string;view?:string;voucher?:string;write?:boolean};
const reports=['Balance Sheet','Profit & Loss','Trial Balance','Receipts and Payments','Cash Flow','Funds Flow','Funds Flow Summary','Group Summary','Party Group Summary','Statistics','Customer Ledger','Supplier Ledger','Sales Report','Purchase Report','Expense Report','Cash & Bank','Inventory Valuation','Cost Category Summary'];
const stock=[['Stock Summary','summary'],['Stock Groups','group'],['Stock Categories','category'],['Stock Items','items'],['Godown Summary','godown-report'],['Stock Movement Analysis','movement'],['Physical Stock','physical'],['Stock Journals','journal'],['Sales Orders','sale'],['Purchase Orders','purchase'],['Job Work','job'],['Delivery Notes','delivery'],['Receipt Notes','receipt'],['Stock Valuation','valuation']];
const vouchers=[['Contra','transfer'],['Payment','payment'],['Receipt','receipt'],['Journal','journal'],['Sales','invoice'],['Purchase','bill'],['Credit Note','credit-note'],['Debit Note','debit-note'],['Stock Journal','stock-journal'],['Physical Stock','physical'],['Delivery Note','delivery'],['Receipt Note','receipt-note'],['Sales Order','sale-order'],['Purchase Order','purchase-order']];
const categories:{name:string;items:Destination[]}[]=[
  {name:'Common Reports',items:[{label:'Day Book',section:'Analysis'},{label:'Ledger Vouchers',section:'Ledgers'},{label:'Chart of Accounts',section:'Masters',view:'ledgers'},
    ...reports.slice(0,4).map(label=>({label,section:'Reports',view:label})),{label:'Master and Voucher Statistics',section:'Reports',view:'Statistics'}]},
  {name:'Final Accounts Reports',items:reports.map(label=>({label,section:'Reports',view:label}))},
  {name:'Ledger and Group Reports',items:[{label:'Ledger Vouchers',section:'Ledgers'},{label:'Group Summary',section:'Reports',view:'Group Summary'},
    {label:'Cost Centre Summary',section:'Reports',view:'Cost Category Summary'}]},
  {name:'Receivables and Payables',items:[{label:'Outstanding and Interest',section:'Outstanding'},
    ...['Customer Ledger','Supplier Ledger'].map(label=>({label,section:'Reports',view:label}))]},
  {name:'Banking Utilities',items:[{label:'Cash and Bank Accounts',section:'Banking',view:'accounts'},{label:'Bank Reconciliation',section:'Banking',view:'reconcile'},
    {label:'Cheque Management',section:'Banking',view:'cheques'},{label:'Deposit Slips',section:'Banking',view:'deposits'}]},
  {name:'Voucher Creation',items:vouchers.map(([label,voucher])=>({label,section:'Transactions',voucher,write:true}))},
  {name:'Masters',items:PRIME_MASTER_OPTIONS.map(m=>({label:m.label,section:m.section,view:m.view}))},
  {name:'Inventory Reports and Masters',items:stock.map(([label,view])=>({label,section:'Stock workspace',view}))},
  {name:'Other',items:[{label:'Gateway',section:'Overview'},{label:'Companies',section:'Companies'},{label:'Reports and MIS',section:'MIS'},{label:'Ratio Analysis',section:'MIS',view:'Ratio Analysis'},
    {label:'Scenarios',section:'Reports',view:'Scenarios'},{label:'Reversing Journal Register',section:'Reports',view:'Reversing Journal Register'},
    {label:'Cost Centres and Budgets',section:'Planning'},{label:'Purchase and Suppliers',section:'Purchases'}]},
];
export function PrimeGoTo({canWrite,onClose,onNavigate}:{canWrite:boolean;onClose:()=>void;onNavigate:(d:Destination)=>void}) {
  const search=useRef<HTMLInputElement>(null);
  useEffect(()=>{search.current?.focus();},[]);
  const [query,setQuery]=useState(''),[expanded,setExpanded]=useState<string[]>(['Common Reports']),[index,setIndex]=useState(0);
  const matches=categories.map(c=>({...c,items:c.items.filter(i=>(i.label+' '+c.name).toLowerCase().includes(query.toLowerCase()))})).filter(c=>c.items.length);
  const visible=matches.flatMap(c=>query||expanded.includes(c.name)?c.items.filter(i=>!i.write||canWrite):[]);
  return <PrimeDialog title="Go To" onClose={onClose}><div className="prime-go-menu">
    <input ref={search} autoFocus aria-label="Find reports and vouchers" placeholder="Find reports, masters or vouchers" value={query} onChange={e=>{setQuery(e.target.value);setIndex(0);}}
      onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setIndex(n=>Math.max(0,Math.min(visible.length-1,n+(e.key==='ArrowDown'?1:-1))));}
        if(e.key==='Enter'&&visible[index]){e.preventDefault();onNavigate(visible[index]);}}}/>
    <div className="prime-go-list">{matches.map(c=><section key={c.name}><button className="prime-go-heading" aria-expanded={!!query||expanded.includes(c.name)}
      onClick={()=>setExpanded(v=>v.includes(c.name)?v.filter(n=>n!==c.name):[...v,c.name])}>{query||expanded.includes(c.name)?'▾':'▸'} {c.name}</button>
      {(query||expanded.includes(c.name))&&c.items.filter(i=>!i.write||canWrite).map((item,i)=>{
        const selected=visible[index]===item;return <button key={item.label+':'+i} className={selected?'prime-go-selected':''} onClick={()=>onNavigate(item)}>{item.label}</button>;})}</section>)}
      {!matches.length&&<p>No matching reports or masters.</p>}</div><button onClick={onClose}>Close</button></div></PrimeDialog>;
}
