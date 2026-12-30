import { NumberInput } from '@erp/components/ui/NumberInput';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import { PrimeDialog } from './PrimeDialog';
import './prime-day-book.css';
import './prime-scenarios.css';

type Line = {account:string; debit:string; credit:string};
type Journal = {id:number; number:string; date:string; until:string; narration:string; lines:Line[]; cancelled:boolean};
type Scenario = {id:number; name:string; includeActuals:boolean; includeReversing:boolean};
type Preview = {code:string; name:string; actual:string; adjustment:string; balance:string};
type Data = {journals:Journal[]; scenarios:Scenario[]; preview?:Preview[]; applied?:number[]};
type Account = {code:string; name:string; control:boolean};
const blankLine=():Line=>({account:'',debit:'',credit:''});
const format=(v:string|number)=>Number(v).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});

export function PrimeScenarios({company,companyId,accounts,fiscalMonth,start,end,canWrite,initialView,onPeriod,onClose,onCompany,onGoTo}:{
  company:string; companyId:number; accounts:Account[]; fiscalMonth:number; start:string; end:string; canWrite:boolean;
  initialView:string; onPeriod:(a:string,b:string)=>void; onClose:()=>void; onCompany:()=>void; onGoTo:()=>void;
}) {
  const [view,setView]=useState(initialView),[data,setData]=useState<Data>({journals:[],scenarios:[]});
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[modal,setModal]=useState<'journal'|'scenario'|'period'|'cancel'|null>(null);
  const [journal,setJournal]=useState<Journal|null>(null),[scenario,setScenario]=useState<Scenario|null>(null);
  const [selected,setSelected]=useState(0),[month,setMonth]=useState(''),[from,setFrom]=useState(start),[through,setThrough]=useState(end);
  const [command,setCommand]=useState(''),[refresh,setRefresh]=useState(0);
  const [activeMonth,setActiveMonth]=useState(0);
  const isRegister=view==='Reversing Journal Register';
  useEffect(()=>{let live=true;setError('');api.get<Data>('/accounting/scenarios/',{params:!isRegister&&selected?{scenario:selected,start,end}:{}})
    .then(r=>{if(live){setData(r.data);if(!selected&&r.data.scenarios.length)setSelected(r.data.scenarios[0].id);}})
    .catch(e=>{if(live)setError(financeErrorMessage(e));});return()=>{live=false;};
  },[companyId,isRegister,selected,start,end,refresh]);
  const openJournal=(j?:Journal)=>{setJournal(j?{...j,lines:j.lines.map(l=>({...l}))}:{id:0,number:'',date:start,until:end,narration:'',lines:[blankLine(),blankLine()],cancelled:false});setCommand(crypto.randomUUID());setError('');setModal('journal');};
  const openScenario=(s?:Scenario)=>{setScenario(s?{...s}:{id:0,name:'',includeActuals:true,includeReversing:true});setError('');setModal('scenario');};
  const save=async(payload:Record<string,unknown>)=>{setBusy(true);setError('');try{
    const r=await api.post('/accounting/scenarios/',payload);
    if(payload.action==='save-scenario')setSelected(r.data.id);
    setModal(null);setRefresh(n=>n+1);
  }catch(e){setError(financeErrorMessage(e));}finally{setBusy(false);}};
  const updateLine=(i:number,field:keyof Line,value:string)=>setJournal(j=>j?{...j,lines:j.lines.map((l,n)=>n!==i?l:{...l,[field]:value,...(field==='debit'&&Number(value)>0?{credit:''}:field==='credit'&&Number(value)>0?{debit:''}:{})})}:j);
  const year=Number(start.slice(0,4))-(Number(start.slice(5,7))<fiscalMonth?1:0);
  const months=Array.from({length:12},(_,i)=>{const d=new Date(year,fiscalMonth-1+i,1,12);
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');});
  const close=()=>{if(modal){setModal(null);setError('');}else if(month)setMonth('');else onClose();};
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(document.querySelector('dialog[open]'))return;
    if(modal==='journal'){
      if(e.key==='F2'){e.preventDefault();e.stopImmediatePropagation();document.querySelector<HTMLInputElement>('#reversing-journal-form input[type=date]')?.focus();}
      else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();setModal(null);setError('');}
      return;
    }
    if(isRegister&&!month&&['ArrowUp','ArrowDown','Enter'].includes(e.key)){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key==='Enter')setMonth(months[activeMonth]);
      else setActiveMonth(n=>Math.max(0,Math.min(11,n+(e.key==='ArrowDown'?1:-1))));
      return;
    }
    const action=e.key==='Escape'?close:e.key==='F2'?()=>{setFrom(start);setThrough(end);setModal('period');}:
      e.key==='F3'?onCompany:e.altKey&&e.key.toLowerCase()==='c'&&isRegister&&canWrite?()=>openJournal():
      e.key.toLowerCase()==='g'?onGoTo:e.key.toLowerCase()==='q'?close:
      e.key.toLowerCase()==='h'?()=>{setView(isRegister?'Scenarios':'Reversing Journal Register');setMonth('');}:null;
    if(action&&(!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLSelectElement)&&!(e.target instanceof HTMLTextAreaElement)||e.key.startsWith('F')||e.key==='Escape')){
      e.preventDefault();e.stopImmediatePropagation();action();}};
    window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);
  });
  const visible=data.journals.filter(j=>j.date>=start&&j.date<=end&&(!month||j.date.startsWith(month)));
  const selectedScenario=data.scenarios.find(s=>s.id===selected);
  return createPortal(<section className="prime-day-screen scenario-screen" aria-label={view}>
    <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div><nav>
      <button onClick={onCompany}>K: Company</button><button onClick={onGoTo}>G: Go To</button><button onClick={()=>window.print()}>P: Print</button>
    </nav></header>
    <div className="pd-title"><strong>{isRegister&&month?'Reversing Journal Vouchers':view}</strong><b>{company}</b><button onClick={close}>×</button></div>
    <div className="scenario-body">
      {error&&!modal&&<p role="alert">{error}</p>}
      {isRegister?<>
        {!month?<><div className="scenario-register-head"><strong>P a r t i c u l a r s</strong><div>Reversing Journal<br/>{company}<br/>{start} to {end}</div></div>
          <div className="scenario-row scenario-heading"><span></span><b>Total Vouchers</b><b>Cancelled</b></div>
          {months.map((m,i)=>{const rows=visible.filter(j=>j.date.startsWith(m));return <button key={m} className={'scenario-row'+(i===activeMonth?' scenario-active':'')} onMouseEnter={()=>setActiveMonth(i)} onFocus={()=>setActiveMonth(i)} onClick={()=>setMonth(m)}>
            <span>{new Date(m+'-01T12:00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</span><span>{rows.length||''}</span><span>{rows.filter(j=>j.cancelled).length||''}</span>
          </button>;})}
          <div className="scenario-row scenario-heading"><b>Grand Total</b><b>{visible.length}</b><b>{visible.filter(j=>j.cancelled).length}</b></div></>:
          <><button onClick={()=>setMonth('')}>← Back to months</button><div className="scenario-row scenario-heading"><b>Date / Number</b><b>Applicable until</b><b>Status</b></div>
          {visible.map(j=><button className="scenario-row" key={j.id} onClick={()=>openJournal(j)} disabled={!canWrite||j.cancelled}>
            <span>{j.date} · {j.number}</span><span>{j.until}</span><span>{j.cancelled?'Cancelled':'Active'}</span></button>)}
          {!visible.length&&<p>No reversing journals in this month.</p>}</>}
      </>:<>
        <div className="scenario-toolbar"><label>Scenario <select value={selected} onChange={e=>setSelected(Number(e.target.value))}><option value={0}>Select scenario</option>
          {data.scenarios.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {canWrite&&<><button onClick={()=>openScenario()}>Create Scenario</button><button disabled={!selectedScenario} onClick={()=>openScenario(selectedScenario)}>Alter</button></>}
          <button onClick={()=>setView('Reversing Journal Register')}>Reversing Journal Register</button></div>
        <p>Scenario trial balance · {end}</p>
        <div className="scenario-row scenario-heading scenario-preview"><b>Ledger</b><b>Actual</b><b>Adjustment</b><b>Scenario</b></div>
        {(data.preview??[]).map(r=><div className="scenario-row scenario-preview" key={r.code}><span>{r.name}</span><span>{format(r.actual)}</span><span>{format(r.adjustment)}</span><span>{format(r.balance)}</span></div>)}
        {!!selected&&!data.preview&&!error&&<p>Loading scenario…</p>}{!selected&&<p>Create or select a scenario to view its balances.</p>}
      </>}
    </div>
    <aside className="pd-side"><button onClick={()=>{setFrom(start);setThrough(end);setModal('period');}}><kbd>F2:</kbd> Period</button>
      <button onClick={onCompany}><kbd>F3:</kbd> Company</button><div className="pd-side-space"/>
      {isRegister&&canWrite&&<button onClick={()=>openJournal()}><kbd>Alt+C:</kbd> Create</button>}
      <button onClick={()=>{setView(isRegister?'Scenarios':'Reversing Journal Register');setMonth('');}}><kbd>H:</kbd> {isRegister?'Scenarios':'Register'}</button>
    </aside>
    <footer className="pd-footer"><button onClick={close}>Q: Quit</button></footer>
    {modal==='journal'&&journal&&<section className="prime-day-screen scenario-entry" aria-label="Reversing Journal entry"
      onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setModal(null);setError('');}}}>
      <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div><nav><button onClick={()=>setModal(null)}>Esc: Quit</button></nav></header>
      <div className="pd-title"><strong>Accounting Voucher Creation</strong><b>{company}</b><button onClick={()=>setModal(null)}>×</button></div>
      <form id="reversing-journal-form" className="scenario-entry-form" onSubmit={e=>{e.preventDefault();void save({...journal,action:'save-journal',commandId:command});}}>
        <div className="scenario-entry-top"><strong>Reversing Journal</strong><label>No. <input autoFocus required value={journal.number} onChange={e=>setJournal({...journal,number:e.target.value})}/></label>
          <div><label>Date <input type="date" required value={journal.date} onChange={e=>setJournal({...journal,date:e.target.value})}/></label>
          <label>Applicable until <input type="date" required min={journal.date} value={journal.until} onChange={e=>setJournal({...journal,until:e.target.value})}/></label></div></div>
        {error&&<p role="alert">{error}</p>}
        <div className="scenario-entry-head"><strong>Particulars</strong><strong>Debit</strong><strong>Credit</strong><span/></div>
        <div className="scenario-lines">{journal.lines.map((l,i)=><div key={i}>
          <select aria-label="Ledger" required value={l.account} onChange={e=>updateLine(i,'account',e.target.value)}><option value="">Select ledger</option>
            {accounts.filter(a=>!a.control).map(a=><option key={a.code} value={a.code}>{a.name}</option>)}</select>
          {(['debit','credit'] as const).map(f=><NumberInput key={f} aria-label={f} placeholder={f} min="0" step="0.01" value={l[f]} onChange={e=>updateLine(i,f,e.target.value)}/>)}
          <button type="button" disabled={journal.lines.length<=2} onClick={()=>setJournal({...journal,lines:journal.lines.filter((_,n)=>n!==i)})}>×</button>
        </div>)}</div>
        <button className="scenario-add" type="button" onClick={()=>setJournal({...journal,lines:[...journal.lines,blankLine()]})}>Add line</button>
        <div className="scenario-entry-total">Total <b>{format(journal.lines.reduce((n,l)=>n+Number(l.debit||0),0))}</b><b>{format(journal.lines.reduce((n,l)=>n+Number(l.credit||0),0))}</b></div>
        <label>Narration<textarea value={journal.narration} onChange={e=>setJournal({...journal,narration:e.target.value})}/></label>
      </form>
      <aside className="pd-side"><button onClick={()=>document.querySelector<HTMLInputElement>('#reversing-journal-form input[type=date]')?.focus()}><kbd>F2:</kbd> Date</button>
        <button onClick={()=>setJournal({...journal,lines:[...journal.lines,blankLine()]})}>Add line</button>
        {!!journal.id&&<button onClick={()=>setModal('cancel')}>Cancel journal</button>}</aside>
      <footer className="pd-footer"><button onClick={()=>setModal(null)}>Q: Quit</button><button disabled={busy} type="submit" form="reversing-journal-form">A: Accept</button></footer>
    </section>}
    {modal&&modal!=='journal'&&<PrimeDialog title={modal==='scenario'?'Reporting Scenario':modal==='cancel'?'Cancel Reversing Journal':'Change Period'} onClose={()=>{setModal(null);setError('');}} busy={busy}>
      {error&&<p role="alert">{error}</p>}
      {modal==='cancel'&&journal&&<div><p>Cancel journal {journal.number}? It will be excluded from scenarios.</p><button disabled={busy} onClick={()=>void save({action:'cancel-journal',id:journal.id})}>Confirm cancellation</button></div>}
      {modal==='scenario'&&scenario&&<form className="scenario-form" onSubmit={e=>{e.preventDefault();void save({...scenario,action:'save-scenario'});}}>
        <label>Name<input required value={scenario.name} onChange={e=>setScenario({...scenario,name:e.target.value})}/></label>
        <label><input type="checkbox" checked={scenario.includeActuals} onChange={e=>setScenario({...scenario,includeActuals:e.target.checked})}/> Include actuals</label>
        <label><input type="checkbox" checked={scenario.includeReversing} onChange={e=>setScenario({...scenario,includeReversing:e.target.checked})}/> Include reversing journals</label>
        <button type="submit" disabled={busy}>Accept</button></form>}
      {modal==='period'&&<form className="scenario-form" onSubmit={e=>{e.preventDefault();if(from<=through){onPeriod(from,through);setModal(null);}}}>
        <label>From<input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>To<input type="date" required min={from} value={through} onChange={e=>setThrough(e.target.value)}/></label><button>Accept</button></form>}
    </PrimeDialog>}
  </section>,document.body);
}
