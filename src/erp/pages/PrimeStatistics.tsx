import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import { PrimeDialog } from './PrimeDialog';
import './prime-day-book.css';

type Entry={date:string;number:string;status:string};
type VoucherStat={id:number|null;kind:string;name:string;count:number;cancelled:number;entries:Entry[]};
type Statistics={vouchers:VoucherStat[];masters:{name:string;count:number}[]};
type Config={vertical:boolean;defaultSort:boolean;entriesOnly:boolean;stripe:boolean};
const defaults:Config={vertical:false,defaultSort:false,entriesOnly:false,stripe:false};
const defaultOrder=['transfer','payment','receipt','journal','invoice','bill','credit-note','debit-note','sale-order','purchase-order','stock-journal','physical','delivery','receipt-note'];
const monthName=(d:Date)=>d.toLocaleDateString('en-GB',{month:'long'});
export function PrimeStatistics({company,companyId,start,end,fiscalMonth,onPeriod,onClose,onCompany,onGoTo,onMaster,onExport}:{
  company:string;companyId:number;start:string;end:string;fiscalMonth:number;onPeriod:(a:string,b:string)=>void;
  onClose:()=>void;onCompany:()=>void;onGoTo:()=>void;onMaster:(name:string)=>void;onExport:(rows:Record<string,unknown>[])=>void;
}) {
  const [data,setData]=useState<Statistics|null>(null),[error,setError]=useState('');
  const [selected,setSelected]=useState<string|null>(null),[month,setMonth]=useState<string|null>(null);
  const [modal,setModal]=useState<'period'|'configure'|null>(null),[from,setFrom]=useState(start),[through,setThrough]=useState(end);
  const [config,setConfig]=useState<Config>(defaults),[draftConfig,setDraftConfig]=useState<Config>(defaults);
  const configure=()=>{setDraftConfig(config);setModal('configure');};
  useEffect(()=>{let active=true;setData(null);setError('');setSelected(null);setMonth(null);
    api.get<Statistics>('/accounting/statistics/',{params:{start,end}}).then(r=>{if(active)setData(r.data);})
      .catch(e=>{if(active)setError(financeErrorMessage(e));});return()=>{active=false;};},[companyId,start,end]);
  const current=data?.vouchers.find(v=>String(v.id??v.kind)===selected);
  const period=()=>{setFrom(start);setThrough(end);setModal('period');};
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(document.querySelector('dialog[open]'))return;
    const action=e.key==='Escape'||e.key.toLowerCase()==='q'?()=>{if(month)setMonth(null);else if(selected)setSelected(null);else onClose();}:
      e.key==='F2'?period:e.key==='F3'?onCompany:e.key==='F12'?configure:null;
    if(action){e.preventDefault();e.stopImmediatePropagation();action();}};
    window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);},[month,selected,onClose,onCompany,start,end,config]);
  const months=Array.from({length:12},(_,i)=>{const endDate=new Date(end+'T12:00:00');const startYear=endDate.getMonth()+1<fiscalMonth?endDate.getFullYear()-1:endDate.getFullYear();
    const d=new Date(startYear,fiscalMonth-1+i,1,12);const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');return {key,name:monthName(d)};});
  const exportData=()=>{if(data)onExport(current?current.entries:data.vouchers.map(v=>({voucherType:v.name,count:v.count,cancelled:v.cancelled})));};
  return createPortal(<section className="prime-day-screen" aria-label="Statistics">
    <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div><nav><button onClick={onCompany}>K: Company</button><button onClick={onGoTo}>G: Go To</button>
      <button onClick={exportData}>E: Export</button><button onClick={()=>window.print()}>P: Print</button></nav></header>
    <div className="pd-title"><strong>{month?'Voucher Register':current?'Voucher Monthly Register':'Statistics'}</strong><b>{company}</b>
      <button onClick={()=>month?setMonth(null):current?setSelected(null):onClose()}>×</button></div>
    <div className={'pd-body rp-body'+(config.vertical?' rp-vertical':'')+(config.stripe?' rp-striped':'')}>
      {error?<p role="alert">{error}</p>:!data?<p>Loading statistics…</p>:current?<section className="rp-side">
        <header><strong>{current.name}</strong><div>{company}<small>{start} to {end}</small></div></header>
        <div className="rp-lines">{month?current.entries.filter(e=>e.date.startsWith(month)).map((e,i)=><div className="rp-row" key={i}><span>{e.date} · {e.number}</span><b>{e.status}</b></div>):
          months.map(m=><button className="rp-row" key={m.key} onClick={()=>setMonth(m.key)}><span>{m.name}</span><b>{current.entries.filter(e=>e.date.startsWith(m.key)&&e.status!=='cancelled').length}</b></button>)}</div>
        <footer className="rp-row"><strong>Total</strong><b>{current.count}</b></footer></section>:
        <><section className="rp-side"><header><strong>Types of Vouchers</strong><div>{company}<small>{start} to {end}</small></div></header>
          <div className="rp-lines">{data.vouchers.filter(v=>!config.entriesOnly||v.count||v.cancelled).sort((a,b)=>config.defaultSort?(defaultOrder.indexOf(a.kind)<0?999:defaultOrder.indexOf(a.kind))-(defaultOrder.indexOf(b.kind)<0?999:defaultOrder.indexOf(b.kind)):a.name.localeCompare(b.name)).map(v=><button className="rp-row" key={v.id??v.kind}
            onClick={()=>setSelected(String(v.id??v.kind))}><span>{v.name}</span><b>{v.count}{v.cancelled?` (${v.cancelled} cancelled)`:''}</b></button>)}</div>
          <footer className="rp-row"><strong>Total</strong><b>{data.vouchers.reduce((n,v)=>n+v.count,0)}</b></footer></section>
        <section className="rp-side"><header><strong>Types of Accounts</strong><div>{company}<small>{start} to {end}</small></div></header>
          <div className="rp-lines">{data.masters.map(m=><button className="rp-row" key={m.name} onClick={()=>onMaster(m.name)}><span>{m.name}</span><b>{m.count}</b></button>)}</div></section></>}
    </div>
    <aside className="pd-side"><button onClick={period}><kbd>F2:</kbd> Period</button><button onClick={onCompany}><kbd>F3:</kbd> Company</button></aside>
    <footer className="pd-footer"><button onClick={()=>month?setMonth(null):current?setSelected(null):onClose()}>Q: Quit</button>
      <button className="pd-footer-config" onClick={configure}>F12: Configure</button></footer>
    {modal==='period'&&<PrimeDialog compact title="Change Period" onClose={()=>setModal(null)}><form onSubmit={e=>{e.preventDefault();if(from<=through){onPeriod(from,through);setModal(null);}}}>
      <label>From <input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label>To <input type="date" required min={from} value={through} onChange={e=>setThrough(e.target.value)}/></label>
      <button>Accept</button><button type="button" onClick={()=>setModal(null)}>Cancel</button></form></PrimeDialog>}
    {modal==='configure'&&<PrimeDialog compact title="Statistics Configuration" onClose={()=>setModal(null)}>
      {([['vertical','Show Vertical Statistics'],['defaultSort','Sort by default voucher'],['entriesOnly','Show Voucher Type having entries only'],['stripe','Enable Stripe View']] as const).map(([key,label])=>
        <label key={key}><input type="checkbox" checked={draftConfig[key]} onChange={e=>setDraftConfig(c=>({...c,[key]:e.target.checked}))}/> {label}</label>)}
      <button onClick={()=>{setConfig(draftConfig);setModal(null);}}>Accept</button><button onClick={()=>setModal(null)}>Cancel</button></PrimeDialog>}
  </section>,document.body);
}
