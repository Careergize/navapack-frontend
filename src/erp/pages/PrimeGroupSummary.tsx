import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { PrimeDialog } from './PrimeDialog';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import './prime-day-book.css';
import { standardParents, controlGroups } from './primeGroupHierarchy';

type Group={id:number;name:string;parent_id:number|null};
type Summary={id:number|null;balance:string;opening?:string};
type Ledger={code:string;name:string;groupId:number|null;balance:string;opening?:string};
type Month={month:string;debit:string;credit:string;balance:string;entries:{date:string;number:string;debit:string;credit:string}[]};
type Monthly={opening:string;months:Month[]};
const money=(n:number)=>n.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
export function PrimeGroupSummary({company,groups:rawGroups,summary,ledgers:rawLedgers,start,end,onPeriod,onClose,onCompany,onGoTo,onLedger,onExport,onCreateGroup,loading=false}:{
  company:string;groups:Group[];summary:Summary[];ledgers:Ledger[];start:string;end:string;
  onPeriod:(a:string,b:string)=>void;onClose:()=>void;onCompany:()=>void;onGoTo:()=>void;onLedger:(code:string)=>void;onExport:(rows:Record<string,unknown>[])=>void;
  onCreateGroup?:()=>void;loading?:boolean;
}) {
  const groups=useMemo(()=>rawGroups.map(g=>({...g,parent_id:g.parent_id??rawGroups.find(p=>p.name===standardParents[g.name])?.id??null})),[rawGroups]);
  const ledgers=useMemo(()=>rawLedgers.map(l=>{
    const group=rawGroups.find(g=>g.id===l.groupId), target=controlGroups[l.code.split(':').at(-1)||''];
    const mapped=group&&['Assets','Liabilities'].includes(group.name)?rawGroups.find(g=>g.name===target):undefined;
    return mapped?{...l,groupId:mapped.id}:l;
  }),[rawLedgers,rawGroups]);
  const [group,setGroup]=useState<number|null>(null),[ledgerWise,setLedgerWise]=useState(false);
  const [monthly,setMonthly]=useState(false),[month,setMonth]=useState<Month|null>(null);
  const [selected,setSelected]=useState<string|null>(null);
  const [monthData,setMonthData]=useState<Monthly|null>(null),[monthError,setMonthError]=useState('');
  const [modal,setModal]=useState<'group'|'period'|'configure'|null>('group');
  const [initialGroup,setInitialGroup]=useState(true),[groupQuery,setGroupQuery]=useState(''),[groupIndex,setGroupIndex]=useState(0);
  const [showOpening,setShowOpening]=useState(false),[draftOpening,setDraftOpening]=useState(false);
  const [from,setFrom]=useState(start),[through,setThrough]=useState(end),[zero,setZero]=useState(false),[draftZero,setDraftZero]=useState(false);
  const [stripe,setStripe]=useState(false),[draftStripe,setDraftStripe]=useState(false);
  const groupMap=new Map(groups.map(g=>[g.id,g]));
  const balances=new Map(summary.map(s=>[s.id,0]));
  const openings=new Map(summary.map(s=>[s.id,0]));
  for(const l of ledgers){let id=l.groupId;const seen=new Set<number>();while(id!==null&&!seen.has(id)){
    seen.add(id);balances.set(id,(balances.get(id)??0)+Number(l.balance));openings.set(id,(openings.get(id)??0)+Number(l.opening??0));id=groupMap.get(id)?.parent_id??null;
  }}
  useEffect(()=>{if(!monthly)return;let active=true;setMonthData(null);setMonthError('');setMonth(null);
    api.get<Monthly>('/accounting/group-monthly/',{params:{start,end,group:group??undefined}}).then(r=>{if(active)setMonthData(r.data);})
      .catch(e=>{if(active)setMonthError(financeErrorMessage(e));});return()=>{active=false;};},[monthly,group,start,end,company]);
  const rows=useMemo(()=>{
    const inside=(id:number|null)=>{const seen=new Set<number>();let p=id;while(p!==null&&!seen.has(p)){if(p===group)return true;seen.add(p);p=groupMap.get(p)?.parent_id??null;}return group===null;};
    // The top-level classifications are represented by their immediate subgroups.
    const roots=new Set(groups.filter(g=>g.parent_id===null&&['Assets','Liabilities','Equity','Income','Expenses'].includes(g.name)).map(g=>g.id));
    const child=groups.filter(g=>group===null?(g.parent_id===null&&!roots.has(g.id)||g.parent_id!==null&&roots.has(g.parent_id)):g.parent_id===group);
    const direct=ledgers.filter(l=>ledgerWise?inside(l.groupId):l.groupId===group||(group===null&&l.groupId!==null&&roots.has(l.groupId)));
    const result=[...(ledgerWise?[]:child.map(g=>({key:'g'+g.id,name:g.name,balance:balances.get(g.id)??0,opening:openings.get(g.id)??0,group:g.id as number|null,code:''}))),
      ...direct.map(l=>({key:'l'+l.code,name:l.name,balance:Number(l.balance),opening:Number(l.opening??0),group:null,code:l.code}))]
      .filter(r=>zero||r.balance!==0||r.opening!==0).sort((a,b)=>a.name.localeCompare(b.name));
    const openingDifference=-ledgers.reduce((n,l)=>n+Number(l.opening??0),0);
    if(group===null&&!ledgerWise&&Math.abs(openingDifference)>=0.005)result.push({key:'opening-difference',name:'Difference in opening balances',balance:openingDifference,opening:0,group:null,code:''});
    return result;
  // The report data changes with the selected company and period.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[groups,summary,ledgers,group,ledgerWise,zero]);
  const rowKeys=monthly?(monthData?.months.map(m=>m.month)??[]):rows.map(r=>r.key);
  const activeKey=rowKeys.includes(selected??'')?selected:rowKeys[0]??null;
  const openRow=(key:string)=>{
    if(monthly){setMonth(monthData?.months.find(m=>m.month===key)??null);return;}
    const r=rows.find(row=>row.key===key);if(r&&r.key!=='opening-difference'){if(r.code)onLedger(r.code);else{setSelected(null);setGroup(r.group);}}
  };
  const groupChoices=[{id:'',name:'Primary'},...[...groups].sort((a,b)=>a.name.localeCompare(b.name)).map(g=>({id:String(g.id),name:g.name}))]
    .filter(g=>g.name.toLowerCase().includes(groupQuery.trim().toLowerCase()));
  const openGroup=()=>{const id=group===null?'':String(group);setGroupQuery('');
    setGroupIndex(id?1+[...groups].sort((a,b)=>a.name.localeCompare(b.name)).findIndex(g=>g.id===group):0);setInitialGroup(false);setModal('group');};
  const period=()=>{setFrom(start);setThrough(end);setModal('period');};
  const configure=()=>{setDraftZero(zero);setDraftStripe(stripe);setDraftOpening(showOpening);setModal('configure');};
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(document.querySelector('dialog[open]'))return;
    if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
      e.preventDefault();e.stopImmediatePropagation();const i=rowKeys.indexOf(activeKey??'');
      const next=e.key==='Home'?0:e.key==='End'?rowKeys.length-1:Math.max(0,Math.min(rowKeys.length-1,i+(e.key==='ArrowDown'?1:-1)));
      const k=rowKeys[next];if(k){setSelected(k);document.getElementById('gs-row-'+k)?.focus({preventScroll:true});document.getElementById('gs-row-'+k)?.scrollIntoView({block:'nearest'});}return;
    }
    if(e.key==='Enter'&&activeKey&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();e.stopImmediatePropagation();openRow(activeKey);return;}
    const action=e.key==='Escape'||e.key.toLowerCase()==='q'?()=>month?setMonth(null):monthly?setMonthly(false):group===null?onClose():setGroup(groupMap.get(group)?.parent_id??null):
      e.key==='F2'?period:e.key==='F3'?onCompany:e.key==='F4'?openGroup:e.key==='F5'?()=>{setMonthly(false);setLedgerWise(v=>!v);}:e.key==='F6'?()=>setMonthly(v=>!v):e.key==='F12'?configure:null;
    if(action){e.preventDefault();e.stopImmediatePropagation();action();}};
    window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);
  });
  const debit=rows.reduce((n,r)=>n+Math.max(0,r.balance),0),credit=rows.reduce((n,r)=>n+Math.max(0,-r.balance),0);
  return createPortal(<section className="prime-day-screen" aria-label="Group Summary">
    <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div><nav><button onClick={onCompany}>K: Company</button><button onClick={onGoTo}>G: Go To</button>
      <button onClick={()=>onExport(rows.map(r=>({name:r.name,debit:Math.max(0,r.balance),credit:Math.max(0,-r.balance)})))}>E: Export</button><button onClick={()=>window.print()}>P: Print</button></nav></header>
    <div className="pd-title"><strong>{monthly?'Group Monthly Summary':'Group Summary'}</strong><b>{company}</b><button onClick={onClose}>×</button></div>
    <div className={'pd-body gs-body'+(stripe?' rp-striped':'')} aria-busy={loading}>
      {loading&&<p role="status">Refreshing balances…</p>}
      <header className="gs-heading"><strong>Particulars</strong><div>{group!==null&&<small>{groupMap.get(group)?.name}</small>}{company}<small>{start===end?end:start+' to '+end}</small>{monthly?<><b>Transactions / Closing Balance</b><span><i>Debit</i><i>Credit</i></span></>:<div className={'gs-bal-heading'+(showOpening?'':' gs-closing-only')}>{showOpening&&<b>Opening Balance</b>}<b>Closing Balance</b><span>{showOpening&&<><i>Debit</i><i>Credit</i></>}<i>Debit</i><i>Credit</i></span></div>}</div></header>
      {monthly?<><div className="gs-lines">{monthError?<p role="alert">{monthError}</p>:!monthData?<p>Loading…</p>:<>
        <div className="gs-row gs-month-row"><span>Opening Balance</span><b></b><b></b><b>{Number(monthData.opening)?money(Math.abs(Number(monthData.opening)))+(Number(monthData.opening)<0?' Cr':' Dr'):''}</b></div>
        {monthData.months.map(m=><button id={'gs-row-'+m.month} className={'gs-row gs-month-row'+(activeKey===m.month?' gs-active':'')} key={m.month} onFocus={()=>setSelected(m.month)} onClick={()=>openRow(m.month)}><span>{new Date(m.month+'-01T12:00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</span>
          <b>{Number(m.debit)?money(Number(m.debit)):''}</b><b>{Number(m.credit)?money(Number(m.credit)):''}</b><b>{Number(m.balance)?money(Math.abs(Number(m.balance)))+(Number(m.balance)<0?' Cr':' Dr'):''}</b></button>)}</>}</div>
        <footer className="gs-row gs-month-row"><strong>Grand Total</strong><b>{money(monthData?.months.reduce((n,m)=>n+Number(m.debit),0)??0)}</b><b>{money(monthData?.months.reduce((n,m)=>n+Number(m.credit),0)??0)}</b><b></b></footer></>:
      <><div className="gs-lines">{rows.map(r=><button id={'gs-row-'+r.key} className={'gs-row gs-balance-row'+(showOpening?'':' gs-closing-only')+(activeKey===r.key?' gs-active':'')} key={r.key} onFocus={()=>setSelected(r.key)} onClick={()=>openRow(r.key)}>
        <span>{r.key==='opening-difference'?<i>{r.name}</i>:r.name}</span>{showOpening&&<><b>{r.opening>0?money(r.opening):''}</b><b>{r.opening<0?money(-r.opening):''}</b></>}<b>{r.balance>0?money(r.balance):''}</b><b>{r.balance<0?money(-r.balance):''}</b></button>)}</div>
      <footer className={'gs-row gs-balance-row'+(showOpening?'':' gs-closing-only')}><strong>Grand Total</strong>{showOpening&&<><b>{money(rows.reduce((n,r)=>n+Math.max(0,r.opening),0))}</b><b>{money(rows.reduce((n,r)=>n+Math.max(0,-r.opening),0))}</b></>}<b>{money(debit)}</b><b>{money(credit)}</b></footer></>}
    </div>
    <aside className="pd-side"><button onClick={period}><kbd>F2:</kbd> Period</button><button onClick={onCompany}><kbd>F3:</kbd> Company</button>
      <button onClick={openGroup}><kbd>F4:</kbd> Group</button><div className="pd-side-space"/>
      <button onClick={()=>{setMonthly(false);setLedgerWise(v=>!v);}}><kbd>F5:</kbd> {ledgerWise?'Group-wise':'Ledger-wise'}</button>
      <button onClick={()=>setMonthly(v=>!v)}><kbd>F6:</kbd> {monthly?'Summary':'Monthly'}</button></aside>
    <footer className="pd-footer"><button onClick={()=>monthly?setMonthly(false):group===null?onClose():setGroup(groupMap.get(group)?.parent_id??null)}>Q: Quit</button>
      <button className="pd-footer-config" onClick={configure}>F12: Configure</button></footer>
    {modal==='group'&&<PrimeDialog compact title="Select Group" focusFirstField onClose={()=>initialGroup?onClose():setModal(null)}>
      <label>Name of Group <input value={groupQuery} onChange={e=>{setGroupQuery(e.target.value);setGroupIndex(0);}}
        onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const i=Math.max(0,Math.min(groupChoices.length-1,groupIndex+(e.key==='ArrowDown'?1:-1)));setGroupIndex(i);document.getElementById('gs-choice-'+i)?.scrollIntoView({block:'nearest'});}
          if(e.key==='Enter'&&groupChoices[groupIndex]){e.preventDefault();const id=groupChoices[groupIndex].id;setGroup(id?Number(id):null);setSelected(null);setInitialGroup(false);setModal(null);}}}/></label>
      <h3>List of Groups</h3>{onCreateGroup&&!groupQuery&&<button onClick={()=>{setInitialGroup(false);setModal(null);onCreateGroup();}}>Create</button>}
      <div className="gs-group-choices">{groupChoices.map((g,i)=><button id={'gs-choice-'+i} key={g.id} className={i===groupIndex?'gs-active':''}
        onClick={()=>{setGroup(g.id?Number(g.id):null);setSelected(null);setInitialGroup(false);setModal(null);}}>{g.name}</button>)}</div></PrimeDialog>}
    {modal==='period'&&<PrimeDialog compact title="Change Period" onClose={()=>setModal(null)}><form onSubmit={e=>{e.preventDefault();if(from<=through){onPeriod(from,through);setModal(null);}}}>
      <label>From <input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To <input type="date" required min={from} value={through} onChange={e=>setThrough(e.target.value)}/></label>
      <button>Accept</button><button type="button" onClick={()=>setModal(null)}>Cancel</button></form></PrimeDialog>}
    {modal==='configure'&&<PrimeDialog compact title="Group Summary Configuration" onClose={()=>setModal(null)}>
      <label><input type="checkbox" checked={draftZero} onChange={e=>setDraftZero(e.target.checked)}/> Show zero balances</label>
      <label><input type="checkbox" checked={draftOpening} onChange={e=>setDraftOpening(e.target.checked)}/> Show Opening Balance</label>
      <label><input type="checkbox" checked={draftStripe} onChange={e=>setDraftStripe(e.target.checked)}/> Enable Stripe View</label>
      <button onClick={()=>{setZero(draftZero);setStripe(draftStripe);setShowOpening(draftOpening);setModal(null);}}>Accept</button><button onClick={()=>setModal(null)}>Cancel</button></PrimeDialog>}
    {month&&<PrimeDialog title={'Group vouchers · '+month.month} onClose={()=>setMonth(null)}>
      <div className="gs-lines">{month.entries.map(e=><div className="gs-row" key={e.number}><span>{e.date} · {e.number}</span><b>{money(Number(e.debit))}</b><b>{money(Number(e.credit))}</b></div>)}</div>
      <button onClick={()=>setMonth(null)}>Close</button></PrimeDialog>}
  </section>,document.body);
}
