import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import { PrimeDialog } from './PrimeDialog';
import './prime-day-book.css';

type Row={name:string;value:string|null;unit:string;basis:string;voucherIds:number[]};
type Analysis={groups:Row[];ratios:Row[];currentConfigured:boolean};
type Period={start:string;end:string};
type Config={explanation:boolean;vertical:boolean;stripe:boolean};
type Voucher={id:number;number:string;date:string;kind:string;journal:{accountName:string;debit:string;credit:string}[]};
const defaults:Config={explanation:true,vertical:false,stripe:false};
const fmt=(r:Row)=>{if(r.value===null)return '—';const n=Number(r.value)||0;const v=n.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
  if(r.unit==='ratio')return v+' : 1';if(r.unit==='percent')return v+' %';if(r.unit==='days')return v+' days';
  if(r.unit==='balance')return Math.abs(n).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(n<0?'Cr':'Dr');return v;};
const displayDate=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'}).replaceAll(' ','-');
export function PrimeRatioAnalysis({company,companyId,start,end,canConfigure,onPeriod,onClose,onCompany,onGoTo,onClassify,onExport}:{
  company:string;companyId:number;start:string;end:string;canConfigure:boolean;onPeriod:(a:string,b:string)=>void;
  onClose:()=>void;onCompany:()=>void;onGoTo:()=>void;onClassify:()=>void;onExport:(r:Record<string,unknown>[])=>void;
}) {
  const [columns,setColumns]=useState<Period[]>([]),[data,setData]=useState<Analysis[]>([]),[error,setError]=useState('');
  const [config,setConfig]=useState(defaults),[draft,setDraft]=useState(defaults);
  const [modal,setModal]=useState<'period'|'configure'|'view'|'filter'|'columns'|'save'|'exceptions'|'vouchers'|null>(null);
  const [from,setFrom]=useState(start),[through,setThrough]=useState(end),[filter,setFilter]=useState(''),[filterDraft,setFilterDraft]=useState('');
  const [selected,setSelected]=useState('Working Capital'),[hidden,setHidden]=useState<string[]>([]),[name,setName]=useState(''),[columnIndex,setColumnIndex]=useState(0);
  const [vouchers,setVouchers]=useState<Voucher[]>([]),[voucher,setVoucher]=useState<Voucher|null>(null);
  const [saved,setSaved]=useState<Record<string,{config:Config;filter:string;hidden:string[];columns:Period[]}>>({});
  const storageKey='navapack-ratio-views-'+companyId;
  useEffect(()=>{try{setSaved(JSON.parse(localStorage.getItem(storageKey)??'{}'));}catch{setSaved({});}},[storageKey]);
  useEffect(()=>{setColumns([]);setHidden([]);setFilter('');},[companyId]);
  useEffect(()=>{let active=true;setData([]);setError('');Promise.all([{start,end},...columns].map(p=>api.get<Analysis>('/accounting/ratio-analysis/',{params:p})))
    .then(r=>{if(active)setData(r.map(v=>v.data));}).catch(e=>{if(active)setError(financeErrorMessage(e));});return()=>{active=false;};},[companyId,start,end,columns]);
  const period=()=>{setFrom(start);setThrough(end);setModal('period');};
  const configure=()=>{setDraft(config);setModal('configure');};
  const close=()=>{if(modal){setModal(null);setVoucher(null);}else onClose();};
  const remove=()=>{if(selected&&!hidden.includes(selected))setHidden(h=>[...h,selected]);};
  const restore=()=>setHidden(h=>h.slice(0,-1));
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(document.querySelector('dialog[open]'))return;
    const action=e.key==='Escape'||e.key.toLowerCase()==='q'?close:e.key==='F2'?period:e.key==='F3'?onCompany:e.key==='F12'?configure:
      e.key.toLowerCase()==='h'?()=>setModal('view'):e.key.toLowerCase()==='j'?()=>setModal('exceptions'):e.key.toLowerCase()==='l'?()=>setModal('save'):
      e.key.toLowerCase()==='g'?onGoTo:e.key.toLowerCase()==='e'?exportRows:e.key.toLowerCase()==='f'?()=>{setFilterDraft(filter);setModal('filter');}:
      e.key.toLowerCase()==='r'?remove:e.key.toLowerCase()==='u'?restore:
      e.key.toLowerCase()==='c'?()=>openColumn(-1):e.key.toLowerCase()==='a'&&columns.length?()=>openColumn(0):
      e.key.toLowerCase()==='d'&&columns.length?()=>setColumns(c=>c.slice(1)):e.key.toLowerCase()==='n'?autoColumns:null;
    if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!e.altKey&&!e.ctrlKey){const rows=Array.from(document.querySelectorAll<HTMLButtonElement>('.ratio-row'));
      const index=rows.indexOf(document.activeElement as HTMLButtonElement);const next=Math.max(0,Math.min(rows.length-1,index+(e.key==='ArrowDown'?1:-1)));
      if(rows[next]){e.preventDefault();e.stopImmediatePropagation();rows[next].focus();}return;}
    if(action&&!e.altKey&&!e.ctrlKey){e.preventDefault();e.stopImmediatePropagation();action();}};
    window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);});
  const show=async(r:Row)=>{setSelected(r.name);setVouchers([]);setVoucher(null);setModal('vouchers');try{
    const result=await Promise.all(r.voucherIds.map(id=>api.get<Voucher>('/accounting/vouchers/'+id+'/')));setVouchers(result.map(v=>v.data));
  }catch(e){setError(financeErrorMessage(e));}};
  const visible=(r:Row)=>!hidden.includes(r.name)&&r.name.toLowerCase().includes(filter.toLowerCase());
  const save=()=>{const next={...saved,[name.trim()]:{config,filter,hidden,columns}};setSaved(next);localStorage.setItem(storageKey,JSON.stringify(next));setModal(null);setName('');};
  const addColumn=()=>{if(from>through)return;const p={start:from,end:through};setColumns(c=>columnIndex===-1?[...c,p]:c.map((v,i)=>i===columnIndex?p:v));setModal(null);};
  const openColumn=(i:number)=>{setColumnIndex(i);setFrom(i<0?start:columns[i].start);setThrough(i<0?end:columns[i].end);setModal('columns');};
  const autoColumns=()=>{const d=new Date(start+'T12:00:00');const next:Period[]=[];for(let i=0;i<5;i++){const a=new Date(d.getFullYear(),d.getMonth()-i-1,1,12),b=new Date(d.getFullYear(),d.getMonth()-i,0,12);
    const iso=(v:Date)=>v.getFullYear()+'-'+String(v.getMonth()+1).padStart(2,'0')+'-'+String(v.getDate()).padStart(2,'0');next.push({start:iso(a),end:iso(b)});}setColumns(next);};
  const exportRows=()=>{if(data[0])onExport([...data[0].groups,...data[0].ratios].map(r=>({...r})));};
  const side=(key:'groups'|'ratios',heading:string)=><section className="rp-side ratio-side">
    <header><strong>{heading}</strong><div>{company}<small>For {displayDate(end)}</small></div></header>
    <div className="ratio-column-head">{columns.map((p,i)=><small key={i}>{displayDate(p.end)}</small>)}</div>
    <div className="ratio-lines">{data[0]?.[key].filter(visible).map(r=><div className="ratio-item" key={r.name}>
      <button className={'ratio-row'+(selected===r.name?' ratio-selected':'')} onFocus={()=>setSelected(r.name)} onClick={()=>void show(r)}>
        <strong>{r.name}</strong><b>{fmt(r)}</b>{columns.map((_,i)=>{const other=data[i+1]?.[key].find(v=>v.name===r.name);return <b key={i}>{other?fmt(other):'—'}</b>;})}</button>
      {config.explanation&&r.basis&&<em>({r.basis})</em>}
      {key==='groups'&&['Sundry Debtors','Sundry Creditors'].includes(r.name)&&<em>(as at period end)</em>}
      {config.vertical&&key==='groups'&&r.unit==='balance'&&<em>Sales analysis {(()=>{const sales=Number(data[0].groups.find(v=>v.name==='Sales Accounts')?.value??0);return sales?Math.abs(Number(r.value)/sales*100).toFixed(2)+' %':'—';})()}</em>}
    </div>)}</div></section>;
  return createPortal(<section className="prime-day-screen" aria-label="Ratio Analysis">
    <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div><nav><button onClick={onCompany}>K: Company</button><button onClick={onGoTo}>G: Go To</button><button onClick={exportRows}>E: Export</button><button onClick={()=>window.print()}>P: Print</button></nav></header>
    <div className="pd-title"><strong>Ratio Analysis</strong><b>{company}</b><button onClick={close}>×</button></div>
    <div className={'pd-body rp-body'+(config.stripe?' rp-striped':'')}>{error?<p role="alert">{error}</p>:!data.length?<p>Loading Ratio Analysis…</p>:<>{side('groups','Principal Groups')}{side('ratios','Principal Ratios')}</>}</div>
    <aside className="pd-side"><button onClick={period}>F2: Period</button><button onClick={onCompany}>F3: Company</button><div className="pd-side-space"/>
      <button onClick={()=>setModal('view')}>H: Change View</button><button onClick={()=>setModal('exceptions')}>J: Exception Reports</button>
      <button onClick={()=>setModal('save')}>L: Save View</button><div className="pd-side-space"/>
      <button onClick={()=>{setFilterDraft(filter);setModal('filter');}}>F: Apply Filter</button>
      {filter&&<button onClick={()=>setFilter('')}>E: Clear Filter</button>}<div className="pd-side-space"/>
      <button onClick={()=>openColumn(-1)} disabled={columns.length>=5}>C: New Column</button>
      <button onClick={()=>openColumn(0)} disabled={!columns.length}>A: Alter Column</button>
      <button onClick={()=>setColumns(c=>c.slice(1))} disabled={!columns.length}>D: Delete Column</button>
      <button onClick={autoColumns}>N: Auto Column</button>
      {canConfigure&&<><div className="pd-side-space"/><button onClick={onClassify}>Classify current ledgers</button></>}
    </aside>
    <footer className="pd-footer"><button onClick={close}>Q: Quit</button><button onClick={remove} disabled={!selected}>R: Remove Line</button><button onClick={restore} disabled={!hidden.length}>U: Restore Line</button><button className="pd-footer-config" onClick={configure}>F12: Configure</button></footer>
    {modal==='period'&&<PrimeDialog compact title="Change Period" onClose={()=>setModal(null)}><form onSubmit={e=>{e.preventDefault();if(from<=through){onPeriod(from,through);setModal(null);}}}>
      <label>From <input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To <input type="date" required min={from} value={through} onChange={e=>setThrough(e.target.value)}/></label><button>Accept</button></form></PrimeDialog>}
    {modal==='configure'&&<PrimeDialog compact title="Configuration" onClose={()=>setModal(null)}>
      {([['explanation','Show Explanation'],['vertical','Show Vertical Analysis'],['stripe','Enable Stripe View']] as const).map(([k,t])=><label key={k}><input type="checkbox" checked={draft[k]} onChange={e=>setDraft(v=>({...v,[k]:e.target.checked}))}/> {t}</label>)}
      <button onClick={()=>{setConfig(draft);setModal(null);}}>Accept</button></PrimeDialog>}
    {modal==='view'&&<PrimeDialog compact title="Change View" onClose={()=>setModal(null)}><button onClick={()=>{setConfig(defaults);setFilter('');setHidden([]);setColumns([]);setModal(null);}}>Default view</button>
      {Object.entries(saved).map(([k,v])=><button key={k} onClick={()=>{setConfig(v.config);setFilter(v.filter);setHidden(v.hidden);setColumns(v.columns);setModal(null);}}>{k}</button>)}</PrimeDialog>}
    {modal==='filter'&&<PrimeDialog compact title="Apply Filter" onClose={()=>setModal(null)}><form onSubmit={e=>{e.preventDefault();setFilter(filterDraft);setModal(null);}}><label>Particulars <input value={filterDraft} onChange={e=>setFilterDraft(e.target.value)}/></label><button>Accept</button></form></PrimeDialog>}
    {modal==='save'&&<PrimeDialog compact title="Save View" onClose={()=>setModal(null)}><form onSubmit={e=>{e.preventDefault();if(name.trim())save();}}><label>View name <input required value={name} onChange={e=>setName(e.target.value)}/></label><button>Save</button></form></PrimeDialog>}
    {modal==='columns'&&<PrimeDialog compact title="Column Period" onClose={()=>setModal(null)}><form onSubmit={e=>{e.preventDefault();addColumn();}}><label>From <input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To <input type="date" required min={from} value={through} onChange={e=>setThrough(e.target.value)}/></label><button>Accept</button></form></PrimeDialog>}
    {modal==='exceptions'&&<PrimeDialog title="Ratio Exceptions" onClose={()=>setModal(null)}>{!data[0]?.currentConfigured&&<p>Current ledgers have not been classified.</p>}
      {data[0]?.ratios.filter(r=>r.value===null).map(r=><p key={r.name}>{r.name} · No denominator or supporting data</p>)}<button onClick={()=>setModal(null)}>Close</button></PrimeDialog>}
    {modal==='vouchers'&&<PrimeDialog title={voucher?.number??'Underlying vouchers'} onClose={()=>setModal(null)}>{voucher?<><p>{voucher.date} · {voucher.kind}</p>{voucher.journal.map((j,i)=><p key={i}>{j.accountName} · Dr {j.debit} · Cr {j.credit}</p>)}<button onClick={()=>setVoucher(null)}>Back</button></>:
      vouchers.length?vouchers.map(v=><button key={v.id} onClick={()=>setVoucher(v)}>{v.date} · {v.number}</button>):<p>No underlying vouchers for this line.</p>}<button onClick={()=>setModal(null)}>Close</button></PrimeDialog>}
  </section>,document.body);
}
