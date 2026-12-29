import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import { PrimeDialog } from './PrimeDialog';
import './prime-day-book.css';

type Period={month:string;start:string;end:string;openingWorkingCapital:string;closingWorkingCapital:string;fundsFlow:string;difference:string;voucherIds:number[]};
type Ledger={code?:string|null;ledger:string;source:string;application:string;voucherIds:number[]};
type Flow={months:Period[];summary:Ledger[];groupSummary:Ledger[];workingCapital:{code:string;ledger:string;kind:string;opening:string;closing:string;change:string;voucherIds:number[]}[];opening:string;closing:string};
type Voucher={id:number;number:string;date:string;kind:string;notes:string;journal:{accountName:string;debit:string;credit:string}[]};
const intervals=['daily','weekly','fortnightly','monthly','quarterly','half-yearly','yearly'] as const;
type Interval=typeof intervals[number];
const label=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const money=(n:number,scale:number)=>n? (n/scale).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}):'';
const periodLabel=(p:Period,i:Interval)=>i==='monthly'?new Date(p.start+'T12:00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'}):p.start===p.end?p.start:p.start+' to '+p.end;
export function PrimeFundsFlow({company,companyId,fiscalMonth,start,end,initialSummary,onPeriod,onClose,onCompany,onGoTo,onExport}:{
  company:string;companyId:number;fiscalMonth:number;start:string;end:string;initialSummary:boolean;onPeriod:(a:string,b:string)=>void;
  onClose:()=>void;onCompany:()=>void;onGoTo:()=>void;onExport:(r:Record<string,unknown>[])=>void;
}) {
  const [interval,setInterval]=useState<Interval>('monthly'),[summary,setSummary]=useState(initialSummary);
  const [ledgerWise,setLedgerWise]=useState(false);
  const [drill,setDrill]=useState<{start:string;end:string}|null>(null),[data,setData]=useState<Flow|null>(null),[error,setError]=useState('');
  const [modal,setModal]=useState<'period'|'view'|'configure'|'vouchers'|null>(null);
  const [from,setFrom]=useState(start),[through,setThrough]=useState(end),[scale,setScale]=useState(1),[draftScale,setDraftScale]=useState(1);
  const [stripe,setStripe]=useState(false),[draftStripe,setDraftStripe]=useState(false);
  const [vouchers,setVouchers]=useState<Voucher[]>([]),[selectedVoucher,setSelectedVoucher]=useState<Voucher|null>(null);
  const range=drill??{start,end};
  useEffect(()=>{let active=true;setData(null);setError('');api.get<Flow>('/accounting/funds-flow/',{params:{start:range.start,end:range.end,interval}})
    .then(r=>{if(active)setData(r.data);}).catch(e=>{if(active)setError(financeErrorMessage(e));});return()=>{active=false;};},[companyId,range.start,range.end,interval]);
  const period=()=>{setFrom(start);setThrough(end);setModal('period');};
  const configure=()=>{setDraftScale(scale);setDraftStripe(stripe);setModal('configure');};
  const back=()=>{if(selectedVoucher)setSelectedVoucher(null);else if(modal)setModal(null);else if(drill){setDrill(null);setSummary(false);}else if(summary&&!initialSummary)setSummary(false);else onClose();};
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(document.querySelector('dialog[open]'))return;
    const action=e.key==='Escape'||e.key.toLowerCase()==='q'?back:e.key==='F2'?period:e.key==='F3'?onCompany:e.key==='F5'&&summary?()=>setLedgerWise(v=>!v):e.key==='F12'?configure:e.key.toLowerCase()==='h'?()=>setModal('view'):null;
    if(action){e.preventDefault();e.stopImmediatePropagation();action();}};window.addEventListener('keydown',handler,true);return()=>window.removeEventListener('keydown',handler,true);});
  const showVouchers=async(ids:number[])=>{setVouchers([]);setSelectedVoucher(null);setModal('vouchers');try{
    const result=await Promise.all(ids.map(id=>api.get<Voucher>(`/accounting/vouchers/${id}/`)));setVouchers(result.map(r=>r.data));
  }catch(e){setError(financeErrorMessage(e));}};
  const summaryRows=ledgerWise?data?.summary??[]:data?.groupSummary??[];
  const rows=summary?summaryRows:data?.months??[];
  const max=Math.max(1,...(data?.months??[]).map(m=>Math.abs(Number(m.fundsFlow))));
  const fiscalYear=(s:string)=>Number(s.slice(0,4))-(Number(s.slice(5,7))<fiscalMonth?1:0);
  const displayMonths=interval==='monthly'&&fiscalYear(range.start)===fiscalYear(range.end)?Array.from({length:12},(_,i)=>{
    const index=fiscalYear(range.start)*12+fiscalMonth-1+i;const key=Math.floor(index/12)+'-'+String(index%12+1).padStart(2,'0');
    return {key,label:new Date(key+'-01T12:00:00').toLocaleDateString('en-GB',{month:'long'}),period:data?.months.find(m=>m.month===key)};
  }):(data?.months??[]).map(m=>({key:m.month,label:periodLabel(m,interval),period:m}));
  const exportData=()=>onExport(rows as unknown as Record<string,unknown>[]);
  const total=(key:'fundsFlow'|'source'|'application')=>summary?summaryRows.reduce((n,r)=>n+Number(r[key==='source'?'source':'application']),0):
    (data?.months??[]).reduce((n,r)=>n+Number(r.fundsFlow),0);
  const working=(kind:string,field:'opening'|'closing'|'change')=>(data?.workingCapital??[]).filter(r=>r.kind===kind).reduce((n,r)=>n+Number(r[field]),0)*(kind==='liability'?-1:1);
  return createPortal(<section className="prime-day-screen" aria-label="Funds Flow">
    <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div><nav><button onClick={onCompany}>K: Company</button><button onClick={onGoTo}>G: Go To</button>
      <button onClick={exportData}>E: Export</button><button onClick={()=>window.print()}>P: Print</button></nav></header>
    <div className="pd-title"><strong>{summary?'Funds Flow Summary':'Funds Flow'}</strong><b>{company}</b><button onClick={back}>×</button></div>
    {summary?<div className={'pd-body rp-body fund-summary'+(stripe?' rp-striped':'')}>
      {(['Sources','Applications'] as const).map((side,i)=>{const field=i?'application':'source';return <section className="rp-side" key={side}>
        <header><strong>{side}</strong><div>{company}<small>{range.start} to {range.end}</small></div></header>
        <div className="rp-lines">{summaryRows.filter(r=>Number(r[field])!==0).map(r=><button className="rp-row" key={r.ledger} onClick={()=>void showVouchers(r.voucherIds)}>
          <span>{r.ledger}</span><b>{money(Number(r[field]),scale)}</b></button>)}</div>
        <footer className="rp-row"><strong>Total</strong><b>{money(total(field),scale)}</b></footer></section>;})}
      <div className="fund-working"><div className="gs-row gs-month-row"><strong>Particulars</strong><i>Opening Balance</i><i>Closing Balance</i><i>Working Capital Change</i></div>
        {(['asset','liability','total'] as const).map(kind=><div className="gs-row gs-month-row" key={kind}><strong>{kind==='asset'?'Current Assets':kind==='liability'?'Current Liabilities':'Working Capital'}</strong>
          {(['opening','closing','change'] as const).map(field=><b key={field}>{money(kind==='total'?working('asset',field)-working('liability',field):working(kind,field),scale)}</b>)}</div>)}</div>
      {error&&<p role="alert">{error}</p>}{!data&&!error&&<p>Loading Funds Flow…</p>}
      {data&&data.months.some(m=>Number(m.difference)!==0)&&<p role="status">Working capital does not reconcile. Check current ledger classifications and opening balances.</p>}
    </div>:<div className={'pd-body gs-body'+(stripe?' rp-striped':'')}>
      <header className="gs-heading fund-heading"><strong>Particulars</strong><div>{company}<small>{range.start} to {range.end}</small>
        <b>{summary?'Funds Flow Summary':'Working Capital'}</b><span>{summary?<><i>Source</i><i>Application</i></>:<><i>Opening</i><i>Closing</i><i>Funds Flow</i></>}</span></div></header>
      <div className="gs-lines">{error&&<p role="alert">{error}</p>}{!data&&!error&&<p>Loading Funds Flow…</p>}
        {summary?(data?.summary??[]).map((r,i)=><button className="gs-row" key={r.code??'profit'+i} onClick={()=>void showVouchers(r.voucherIds)}>
          <span>{r.ledger}</span><b>{money(Number(r.source),scale)}</b><b>{money(Number(r.application),scale)}</b></button>):
          displayMonths.map(({key,label,period:m})=><button className="gs-row gs-month-row" key={key} disabled={!m} onClick={()=>{if(m){setDrill({start:m.start,end:m.end});setSummary(true);}}}>
            <span>{label}</span><b>{m&&money(Number(m.openingWorkingCapital),scale)}</b><b>{m&&money(Number(m.closingWorkingCapital),scale)}</b><b>{m&&money(Number(m.fundsFlow),scale)}</b></button>)}
        {summary&&data&&<><div className="gs-row"><strong>Working Capital</strong><b>Opening</b><b>Closing</b></div>
          {data.workingCapital.map(r=><button className="gs-row" key={r.code} onClick={()=>void showVouchers(r.voucherIds)}><span>{r.ledger}</span><b>{money(Number(r.opening),scale)}</b><b>{money(Number(r.closing),scale)}</b></button>)}</>}
        {data&&Number(data.months.reduce((n,m)=>n+Number(m.difference),0))!==0&&<p role="status">Working capital does not reconcile. Check current ledger classifications and opening balances.</p>}
      </div>
      <footer className={'gs-row'+(!summary?' gs-month-row':'')}><strong>Grand Total</strong>{summary?<><b>{money(total('source'),scale)}</b><b>{money(total('application'),scale)}</b></>:
        <><b></b><b></b><b>{money(total('fundsFlow'),scale)}</b></>}</footer>
      {!summary&&<div className="fund-chart" aria-label="Funds flow chart">{displayMonths.map(({key,label,period:m})=><button key={key} disabled={!m} title={m?`${key}: ${m.fundsFlow}`:label} onClick={()=>{if(m){setDrill({start:m.start,end:m.end});setSummary(true);}}}>
        <span style={{height:m?Math.max(1,Math.abs(Number(m.fundsFlow))/max*110):1,background:m&&Number(m.fundsFlow)<0?'#b83232':'#e32020'}}/><small>{interval==='monthly'?label.slice(0,3):key.slice(5)}</small></button>)}</div>}
    </div>}
    <aside className="pd-side"><button onClick={period}><kbd>F2:</kbd> Period</button><button onClick={onCompany}><kbd>F3:</kbd> Company</button>
      {summary&&<button onClick={()=>setLedgerWise(v=>!v)}><kbd>F5:</kbd> {ledgerWise?'Group-wise':'Ledger-wise'}</button>}
      <div className="pd-side-space"/><button onClick={()=>setModal('view')}><kbd>H:</kbd> Change View</button></aside>
    <footer className="pd-footer"><button onClick={back}>Q: Quit</button><button className="pd-footer-config" onClick={configure}>F12: Configure</button></footer>
    {modal==='period'&&<PrimeDialog compact title="Change Period" onClose={()=>setModal(null)}><form onSubmit={e=>{e.preventDefault();if(from<=through){setDrill(null);onPeriod(from,through);setModal(null);}}}>
      <label>From <input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To <input type="date" required min={from} value={through} onChange={e=>setThrough(e.target.value)}/></label><button>Accept</button></form></PrimeDialog>}
    {modal==='view'&&<PrimeDialog compact title="Change View" onClose={()=>setModal(null)}>
      {intervals.map(i=><button key={i} onClick={()=>{setInterval(i);setSummary(false);setDrill(null);setModal(null);}}>{label(i)}</button>)}
      <button onClick={()=>{setSummary(true);setModal(null);}}>Funds Flow Summary</button></PrimeDialog>}
    {modal==='configure'&&<PrimeDialog compact title="Funds Flow Configuration" onClose={()=>setModal(null)}>
      <label>Scale factor <select value={draftScale} onChange={e=>setDraftScale(Number(e.target.value))}>{[1,1000,1000000].map(s=><option key={s} value={s}>{s.toLocaleString()}</option>)}</select></label>
      <label><input type="checkbox" checked={draftStripe} onChange={e=>setDraftStripe(e.target.checked)}/> Enable Stripe View</label>
      <button onClick={()=>{setScale(draftScale);setStripe(draftStripe);setModal(null);}}>Accept</button></PrimeDialog>}
    {modal==='vouchers'&&<PrimeDialog title={selectedVoucher?.number??'Underlying vouchers'} onClose={()=>{setModal(null);setSelectedVoucher(null);}}>
      {selectedVoucher?<><p>{selectedVoucher.date} · {selectedVoucher.kind}</p>{selectedVoucher.journal.map((j,i)=><p key={i}>{j.accountName} · Dr {j.debit} · Cr {j.credit}</p>)}<button onClick={()=>setSelectedVoucher(null)}>Back</button></>:
        vouchers.map(v=><button key={v.id} onClick={()=>setSelectedVoucher(v)}>{v.date} · {v.number}</button>)}
      <button onClick={()=>{setModal(null);setSelectedVoucher(null);}}>Close</button></PrimeDialog>}
  </section>,document.body);
}
