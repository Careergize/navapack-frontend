import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PrimeDialog } from './PrimeDialog';
import './prime-day-book.css';

type Entry={document:number;number:string;date:string;amount:string};
type Row={group:string;account:string|null;party:number|null;name:string;amount:string;entries:Entry[]};
export type ReceiptsPaymentsData={opening:string;closing:string;receipts:Row[];payments:Row[]};
const money=(n:number|string)=>Number(n).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'}).replaceAll(' ','-');
function groups(rows:Row[]) {
  const result=new Map<string,{name:string;amount:number;rows:Row[]}>();
  rows.forEach(r=>{const g=result.get(r.group)||{name:r.group,amount:0,rows:[]};g.amount+=Number(r.amount);g.rows.push(r);result.set(r.group,g);});
  return [...result.values()];
}
export function PrimeReceiptsPayments({data,company,currency,start,end,onPeriod,onCompany,onClose,onGoTo,onLedger,onParty,onDayBook,onExport}:{
  data:ReceiptsPaymentsData;company:string;currency:string;start:string;end:string;onPeriod:(a:string,b:string)=>void;
  onCompany:()=>void;onClose:()=>void;onGoTo:()=>void;onLedger:(code:string)=>void;onParty:(id:number)=>void;onDayBook:()=>void;onExport:(rows:Record<string,unknown>[])=>void;
}) {
  const [ledgerWise,setLedgerWise]=useState(false),[expanded,setExpanded]=useState<string[]>([]),[detail,setDetail]=useState<Row|null>(null);
  const [modal,setModal]=useState<'period'|'view'|'configure'|null>(null),[from,setFrom]=useState(start),[through,setThrough]=useState(end);
  const [config,setConfig]=useState({stripe:false,vertical:false,detailed:false,showCode:false,showCurrency:false});
  const [draftConfig,setDraftConfig]=useState(config);
  const [draftLedgerWise,setDraftLedgerWise]=useState(false);
  const openConfig=()=>{setDraftConfig(config);setDraftLedgerWise(ledgerWise);setModal('configure');};
  const openPeriod=()=>{setFrom(start);setThrough(end);setModal('period');};
  const toggle=(key:string)=>setExpanded(v=>v.includes(key)?v.filter(k=>k!==key):[...v,key]);
  const exportRows=()=>[
    ...(Number(data.opening)>0?[{side:'Receipts',name:'Opening balance',amount:Number(data.opening)}]:[]),
    ...(Number(data.opening)<0?[{side:'Payments',name:'Opening overdraft',amount:-Number(data.opening)}]:[]),
    ...data.receipts.map(r=>({side:'Receipts',name:r.name,amount:r.amount})),
    ...data.payments.map(r=>({side:'Payments',name:r.name,amount:r.amount})),
    ...(Number(data.closing)>0?[{side:'Payments',name:'Closing balance',amount:Number(data.closing)}]:[]),
    ...(Number(data.closing)<0?[{side:'Receipts',name:'Closing overdraft',amount:-Number(data.closing)}]:[]),
  ];
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(document.querySelector('dialog[open]'))return;
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(detail)setDetail(null);else onClose();return;}
      if(modal||detail)return;
      const actions:Record<string,()=>void>={F2:openPeriod,F3:onCompany,F5:()=>setLedgerWise(v=>!v),F12:openConfig,h:()=>setModal('view'),q:onClose};
      const action=actions[e.key]||actions[e.key.toLowerCase()];
      if(action){e.preventDefault();e.stopImmediatePropagation();action();}
    };
    window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);
  },[modal,detail,onClose,onCompany,start,end,config,ledgerWise]);
  const side=(label:string,rows:Row[],balances:{label:string;amount:number}[])=>{
    const grouped=groups(rows), total=rows.reduce((n,r)=>n+Number(r.amount),0)+balances.reduce((n,b)=>n+b.amount,0);
    const rowName=(r:Row)=>config.showCode&&r.account?r.name+' · '+r.account.split(':').at(-1):r.name;
    return <section className="rp-side">
      <header><strong>{label}</strong><div>{company}{config.showCurrency?' · '+currency:''}<small>For {start===end?date(end):date(start)+' to '+date(end)}</small></div></header>
      <div className="rp-lines">
        {balances.map(b=><div className="rp-row" key={b.label}><span>{b.label}</span><b>{money(b.amount)}</b></div>)}
        {ledgerWise?rows.map(r=><button className="rp-row" key={r.group+':'+(r.account??r.party??r.name)} onClick={()=>setDetail(r)}><span>{rowName(r)}</span><b>{money(r.amount)}</b></button>):
          grouped.map(g=><div key={g.name}><button className="rp-row" onClick={()=>toggle(label+g.name)}><span>{g.name}</span><b>{money(g.amount)}</b></button>
            {(config.detailed||expanded.includes(label+g.name))&&g.rows.map(r=><button className="rp-row rp-child" key={r.account??r.party??r.name} onClick={()=>setDetail(r)}><span>{rowName(r)}</span><b>{money(r.amount)}</b></button>)}</div>)}
      </div><footer className="rp-row"><strong>Total</strong><b>{money(total)}</b></footer>
    </section>;
  };
  const opening=Number(data.opening),closing=Number(data.closing);
  return createPortal(<section className="prime-day-screen prime-rp-screen" aria-label="Receipts and Payments">
    <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div>
      <nav><button onClick={onCompany}>K: Company</button><button onClick={onGoTo}>G: Go To</button><button onClick={onDayBook}>Day Book</button>
        <button onClick={()=>onExport(exportRows())}>E: Export</button><button onClick={()=>window.print()}>P: Print</button></nav></header>
    <div className="pd-title"><strong>Receipts and Payments</strong><b>{company}</b><button onClick={onClose}>×</button></div>
    <div className={'pd-body rp-body'+(config.stripe?' rp-striped':'')+(config.vertical?' rp-vertical':'')}>{side('Receipts',data.receipts,[
      ...(opening>0?[{label:'Opening balance',amount:opening}]:[]),...(closing<0?[{label:'Closing overdraft',amount:-closing}]:[])])}
      {side('Payments',data.payments,[...(opening<0?[{label:'Opening overdraft',amount:-opening}]:[]),
        ...(closing>0?[{label:'Closing balance',amount:closing}]:[])])}</div>
    <aside className="pd-side"><button onClick={openPeriod}><kbd>F2:</kbd> Period</button><button onClick={onCompany}><kbd>F3:</kbd> Company</button>
      <div className="pd-side-space"/><button onClick={()=>{setLedgerWise(v=>!v);setExpanded([]);}}><kbd>F5:</kbd> {ledgerWise?'Group-wise':'Ledger-wise'}</button>
      <button className="pd-gap" onClick={()=>setModal('view')}><kbd>H:</kbd> Change View</button>
      <button onClick={onDayBook}><kbd>G:</kbd> Day Book</button>
    </aside>
    <footer className="pd-footer"><button onClick={onClose}>Q: Quit</button><button onClick={openConfig} className="pd-footer-config">F12: Configure</button></footer>
    {modal==='period'&&<PrimeDialog compact title="Change Period" onClose={()=>setModal(null)}>
      <form onSubmit={e=>{e.preventDefault();if(from<=through){onPeriod(from,through);setModal(null);}}}>
        <label>From <input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>To <input type="date" required min={from} value={through} onChange={e=>setThrough(e.target.value)}/></label>
        <button>Accept</button><button type="button" onClick={()=>setModal(null)}>Cancel</button></form></PrimeDialog>}
    {modal==='view'&&<PrimeDialog compact title="Change View" onClose={()=>setModal(null)}>
      {[false,true].map(v=><button key={String(v)} onClick={()=>{setLedgerWise(v);setExpanded([]);setModal(null);}}>{v?'Ledger-wise':'Group-wise'}</button>)}</PrimeDialog>}
    {modal==='configure'&&<PrimeDialog compact title="Report Configuration" onClose={()=>setModal(null)}>
      <label>Type of grouping <select value={String(draftLedgerWise)} onChange={e=>setDraftLedgerWise(e.target.value==='true')}>
        <option value="false">Group-wise</option><option value="true">Ledger-wise</option></select></label>
      <label>Format of report <select value={draftConfig.detailed?'detailed':'condensed'}
        onChange={e=>setDraftConfig(c=>({...c,detailed:e.target.value==='detailed'}))}><option value="condensed">Condensed</option><option value="detailed">Detailed</option></select></label>
      {([['vertical','Show Vertical Receipts & Payments'],['showCode','Display ledger codes'],['showCurrency','Show Base Currency'],['stripe','Enable Stripe View']] as const)
        .map(([key,label])=><label key={key}><input type="checkbox" checked={draftConfig[key]} onChange={e=>setDraftConfig(c=>({...c,[key]:e.target.checked}))}/> {label}</label>)}
      <button onClick={()=>{setConfig(draftConfig);setLedgerWise(draftLedgerWise);setModal(null);}}>Accept</button>
      <button onClick={()=>setModal(null)}>Cancel</button></PrimeDialog>}
    {detail&&<PrimeDialog compact title={detail.name} onClose={()=>setDetail(null)}>
      <div className={config.stripe?'rp-striped':''}>{detail.entries.map((e,i)=><p key={i}>{date(e.date)} · {e.number} · {money(e.amount)}</p>)}</div>
      {detail.account&&<button onClick={()=>onLedger(detail.account!)}>Open ledger</button>}
      {detail.party&&<button onClick={()=>onParty(detail.party!)}>Open party ledger</button>}
      <button onClick={()=>setDetail(null)}>Close</button></PrimeDialog>}
  </section>,document.body);
}
