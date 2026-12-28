import { useEffect, useRef, useState } from 'react';
import { PRIME_MASTER_OPTIONS } from '@erp/lib/primeNavigation';

export function PrimeMasterPicker({intent,onChoose,onClose}:{intent:string;onChoose:(section:string,view:string)=>void;onClose:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null), input=useRef<HTMLInputElement>(null);
  const [query,setQuery]=useState(''),[index,setIndex]=useState(0);
  const options=PRIME_MASTER_OPTIONS.filter(item=>item.label.toLowerCase().includes(query.toLowerCase()));
  useEffect(()=>{dialog.current?.showModal();input.current?.focus();return()=>dialog.current?.close();},[]);
  return <dialog ref={dialog} onCancel={e=>{e.preventDefault();onClose();}} aria-label={`${intent} master`} className="prime-master-dialog"><header><strong>{intent==='Chart'?'Chart of Accounts':`Master ${intent==='Alter'?'Alteration':'Creation'}`}</strong><button type="button" onClick={onClose} aria-label="Close master selection">×</button></header><input ref={input} aria-label="Find master type" value={query} onChange={e=>{setQuery(e.target.value);setIndex(0);}} onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setIndex(n=>Math.max(0,Math.min(options.length-1,n+(e.key==='ArrowDown'?1:-1))));}if(e.key==='Enter'&&options[index]){e.preventDefault();onChoose(options[index].section,options[index].view);}}}/><h2>List of Masters</h2><div className="prime-master-list">{options.map((item,i)=><div key={item.label}>{i===0||options[i-1].group!==item.group?<h3>{item.group}</h3>:null}<button type="button" className={i===index?'prime-selected':''} onFocus={()=>setIndex(i)} onClick={()=>onChoose(item.section,item.view)}>{item.label}</button></div>)}{!options.length&&<p>No matching master types.</p>}</div><footer>↑ ↓ Select · Enter Open · Esc Back</footer></dialog>;
}
