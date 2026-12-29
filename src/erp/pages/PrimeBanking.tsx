import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import { PrimeDialog } from './PrimeDialog';
import { FinanceBanking } from './FinanceBanking';
import { PrimeBankMatch, type MatchSeed } from './PrimeBankMatch';
import './prime-day-book.css';
import './prime-banking.css';

type Row=Record<string,unknown>;
type Profile={id:number;name:string;kind:string;bookBalance:string;ledger:string};
type Activity={bank:number;bookCount:number;bankCount:number;books:string;bankOnly:string};
type Data={profiles:Profile[];activity:Activity[];register:Row[];statementReport:Row[];bookRows:Row[];statementRows:Row[];
  postDated:Row[];cheques:Row[];deposits:Row[];depositCandidates:Row[];adviceReport:Row[];manualRows:Row[];voucherChoices:Row[];
  transactions:Row[];journals:Row[];suggestions:(Row&{candidates:Row[]})[];matches:Row[];reconciliation?:Record<string,string|null>;bank?:number;currency:string};
const menu=[
  {heading:'Reconciliation',items:[['Banking Activities','activities'],['Imported Bank Data','imported']]},
  {heading:'Cheque',items:[['Cheque Printing','printing'],['Cheque Register','register'],['Post-dated Summary','postdated']]},
  {heading:'Other Reports',items:[['Deposit Slip','deposits'],['Payment Advice','advice']]}
];
const entries=menu.flatMap(g=>g.items);
const needsBank=new Set(['imported','printing','postdated','deposits']);
const toolLabels:Record<string,string>={accounts:'Bank Accounts',import:'Import Bank Statement',reconcile:'Manual Reconciliation',smart:'Smart Matching',cheques:'Cheque Management',deposits:'Deposit Slips',payments:'Bank Payments'};
const money=(v:unknown)=>Number(v||0).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=(v:unknown)=>{const s=String(v??'');return /^\d{4}-\d\d-\d\d$/.test(s)?new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'}):s;};
const number=(v:unknown)=>Number(v||0);

export function PrimeBanking({company,companyName,start,end,accounts,parties,canWrite,canConfigure,initialView,onPeriod,onClose,onCompany,onGoTo,onOpen,onChanged}:{
  company:number;companyName:string;start:string;end:string;accounts:{code:string;name:string;cash:boolean;control:boolean}[];
  parties:{id:number;name:string;kind:string}[];canWrite:boolean;canConfigure:boolean;initialView?:string;
  onPeriod:(a:string,b:string)=>void;onClose:()=>void;onCompany:()=>void;onGoTo:()=>void;onOpen:(tab:string)=>void;onChanged:()=>void;
}) {
  const initial=initialView==='reconcile'?'activities':initialView&&entries.some(e=>e[1]===initialView)?initialView:'menu';
  const [view,setView]=useState(initial),[bank,setBank]=useState<number|undefined>(),[data,setData]=useState<Data|null>(null);
  const [error,setError]=useState(''),[modal,setModal]=useState<'bank'|'ledger'|'period'|'configure'|null>(needsBank.has(initial)?'bank':null);
  const [selection,setSelection]=useState(0),[query,setQuery]=useState(''),[choice,setChoice]=useState(0);
  const [countView,setCountView]=useState(false),[reconView,setReconView]=useState(false),[monthly,setMonthly]=useState(false);
  const [from,setFrom]=useState(start),[through,setThrough]=useState(end),[showZero,setShowZero]=useState(true);
  const [tool,setTool]=useState<string|null>(initialView&&toolLabels[initialView]&&initialView!=='deposits'?initialView:null);
  const [detail,setDetail]=useState<Row|null>(null);
  const [partyFilter,setPartyFilter]=useState(''),[includePrinted,setIncludePrinted]=useState(false),[reconciledOnly,setReconciledOnly]=useState(false);
  const [journal,setJournal]=useState<number|undefined>(),[revision,setRevision]=useState(0),[email,setEmail]=useState('');
  const [bankDate,setBankDate]=useState(''),[showReconciled,setShowReconciled]=useState(false),[saving,setSaving]=useState(false);
  const [editing,setEditing]=useState<number|null>(null);
  const [postMonth,setPostMonth]=useState('');
  const [allBanks,setAllBanks]=useState(false);
  const [matchSeed,setMatchSeed]=useState<MatchSeed>({}),[matchOrigin,setMatchOrigin]=useState('summary');
  const [importMonth,setImportMonth]=useState('');
  useEffect(()=>{let live=true;setData(null);setError('');
    api.get<Data>('/accounting/banking/',{params:{asOf:end,start,bank}}).then(r=>{if(live)setData(r.data);})
      .catch(e=>{if(live)setError(financeErrorMessage(e));});return()=>{live=false;};
  },[company,start,end,bank,tool,revision]);
  const banks=useMemo(()=>data?.profiles.filter(p=>p.kind==='bank')??[],[data]);
  const selectedBank=banks.find(b=>b.id===bank);
  const choices=[...(view==='imported'?[{id:0,name:'All Items'}]:[]),...banks].filter(b=>b.name.toLowerCase().includes(query.toLowerCase()));
  const chooseBank=(id:number)=>{setAllBanks(id===0);setBank(id||undefined);setModal(null);setSelection(0);setDetail(null);setMatchSeed({});};
  const pick=()=>{setQuery('');setChoice(Math.max(0,banks.findIndex(b=>b.id===bank)));setModal('bank');};
  const open=(next:string)=>{setView(next);setSelection(0);setCountView(false);setReconView(false);setMonthly(false);setDetail(null);
    setIncludePrinted(false);setReconciledOnly(false);setPartyFilter('');setAllBanks(false);
    if(needsBank.has(next))pick();};
  const back=()=>{if(editing!==null){setEditing(null);return;}if(detail){setDetail(null);return;}if(modal){setModal(null);return;}
    if(tool){setTool(null);return;}if(view!=='menu'){setView(view==='match'?matchOrigin:view==='importDay'?'imported':view==='summary'?'activities':['manual','reconciled','books','statement'].includes(view)?'summary':view==='registerDetail'?'register':view==='postMonth'?'postdated':'menu');setSelection(0);return;}onClose();};
  const period=()=>{setFrom(start);setThrough(end);setModal('period');};
  const openTool=(name:string)=>{setTool(name);setModal(null);};
  const ledgers=[{id:'',name:'All Items'},...Array.from(new Map((data?.adviceReport??[]).filter(r=>r.partyId!=null)
    .map(r=>[String(r.partyId),{id:String(r.partyId),name:String(r.party)}])).values()).sort((a,b)=>a.name.localeCompare(b.name))];
  const pickReport=()=>{if(view==='advice'){setQuery('');setChoice(Math.max(0,ledgers.findIndex(l=>l.id===partyFilter)));setModal('ledger');}else pick();};
  const downloadDocument=async(r:Row,kind:'advice'|'cheque')=>{try{
    const response=kind==='cheque'?await api.post('/accounting/banking/documents/',{cheque:r.id},{responseType:'blob'}):
      await api.get('/accounting/banking/documents/',{params:{kind:'advice',bank:r.bank,id:r.document},responseType:'blob'});
    const url=URL.createObjectURL(response.data);const a=document.createElement('a');a.href=url;a.download=kind+'-'+String(r.number)+'.pdf';a.click();URL.revokeObjectURL(url);
    setRevision(n=>n+1);
  }catch(e){setError(financeErrorMessage(e));}};
  const markAdvice=async(mode:'printed'|'emailed')=>{if(!detail)return;try{
    await api.post('/accounting/banking/',{action:'advice-mark',bank:detail.bank,journal:detail.journal,mode,email});
    setDetail(null);setRevision(n=>n+1);setEmail('');
  }catch(e){setError(financeErrorMessage(e));}};
  const manual=()=>{setBank(data?.bank);setShowReconciled(false);setSelection(0);setView('manual');};
  const startMatch=(row?:Row,side?:'bank'|'books')=>{
    setMatchOrigin(view);setMatchSeed(row&&side==='bank'?{transaction:Number(row.id)}:row&&side==='books'?{journal:Number(row.id??row.journal)}:{});
    setBank(row?.bank?Number(row.bank):data?.bank);setDetail(null);setSelection(0);setView('match');
  };
  const undoMatch=async(reason:string)=>{if(!detail?.reconciliation||!data?.bank)return;setSaving(true);try{
    await api.post('/accounting/banking/',{action:'unreconcile',bank:data.bank,id:detail.reconciliation,reason});
    setDetail(null);setRevision(n=>n+1);setError('');
  }catch(e){setError(financeErrorMessage(e));}finally{setSaving(false);}};
  const [undoReason,setUndoReason]=useState('');
  const [reviewMatch,setReviewMatch]=useState(false);
  const saveManual=async(row:Row,undo=false)=>{if(!data?.bank)return;setSaving(true);try{
    await api.post('/accounting/banking/',undo?{action:'unreconcile',bank:data.bank,id:row.reconciliation,reason:'Manual review'}:
      {action:'manual-reconcile',bank:data.bank,journals:[row.journal],bankDate});
    setDetail(null);setEditing(null);setRevision(n=>n+1);setError('');
  }catch(e){setError(financeErrorMessage(e));}finally{setSaving(false);}};
  const bankRows=banks.map(b=>({...b,bookCount:0,bankCount:0,books:'0',bankOnly:'0',...data?.activity?.find(a=>a.bank===b.id)}))
    .filter(b=>showZero||number(b.bookCount)||number(b.bankCount));
  const activeBank=selectedBank??banks.find(b=>b.id===data?.bank);
  const title:Record<string,string>={menu:'Banking',activities:'Banking Activities',summary:'Bank Reconciliation Summary',
    imported:'Imported Bank Data',printing:'Cheque Printing',register:'Cheque Register',registerDetail:'Cheque Register',
    postdated:'Post-dated Transactions Monthly Summary',deposits:'Deposit Slip',advice:'Payment Advice'};
  const selectedId=activeBank?.id;
  const reportRows=useMemo<Row[]>(()=>{
    if(!data)return [];
    if(view==='menu')return entries.map(e=>({name:e[0],target:e[1]}));
    if(view==='activities')return bankRows.map(b=>({name:b.name,books:countView?b.bookCount:b.books,bankOnly:countView?b.bankCount:b.bankOnly,target:b.id}));
    if(view==='summary'){
      const r=data.reconciliation??{},activity=bankRows.find(b=>b.id===data.bank);
      const pending=(data.manualRows??[]).filter(l=>!l.reconciliation);return [
        {name:'Balance as per Company Books',amount:r.bookBalance,section:true},
        {name:'Unreconciled Transactions',section:true},
        {name:'Available Only in Books',amount:activity?.books,count:activity?.bookCount,target:'books'},
        {name:'Add: Withdrawals not reflected in Bank',amount:r.unpresentedPayments,count:pending.filter(l=>number(l.amount)<0).length},
        {name:'Less: Deposits not reflected in Bank',amount:r.unclearedReceipts,count:pending.filter(l=>number(l.amount)>0).length},
        {name:'Available Only in Bank',amount:r.unrecordedBankNet,count:activity?.bankCount,target:'statement'},
        {name:'Expected Bank Balance',amount:r.adjustedBookBalance,section:true},
        {name:'Balance as per Bank Statement',amount:r.bankBalance},
        {name:'Difference',amount:r.difference,section:true}
      ];
    }
    if(view==='register')return data.register??[];
    if(view==='registerDetail'||view==='printing')return (data.cheques??[]).filter(c=>c.direction==='outgoing'&&String(c.voucherDate)>=start&&String(c.voucherDate)<=end&&(view!=='printing'||includePrinted||!number(c.printed)))
      .map(c=>({...c,name:String(c.number),target:'cheques'}));
    if(view==='postdated'){
      const months=new Map<string,Row>();
      for(const r of data.postDated??[]){const month=String(r.date).slice(0,7);
        const row=months.get(month)??{month,received:0,receivedCount:0,issued:0,issuedCount:0};
        const key=r.direction==='incoming'?'received':'issued',count=key+'Count';
        row[key]=number(row[key])+number(r.amount);row[count]=number(row[count])+1;months.set(month,row);}
      return [...months.values()];
    }
    if(view==='postMonth')return (data.postDated??[]).filter(r=>String(r.date).startsWith(postMonth));
    if(view==='deposits')return (data.depositCandidates??[]).filter(r=>includePrinted||!r.printed);
    if(view==='advice')return (data.adviceReport??[]).filter(r=>(!partyFilter||String(r.partyId)===partyFilter)&&(!reconciledOnly||r.reconciled));
    if(view==='imported'){
      const rows=(data.statementReport??[]).filter(r=>allBanks||r.bank===data.bank);
      if(monthly){const groups=new Map<string,Row>();for(const r of rows){const k=String(r.date).slice(0,7);
        const g=groups.get(k)??{date:k+'-01',deposits:0,withdrawals:0,depositCount:0,withdrawalCount:0};
        const n=number(r.amount);if(n>=0){g.deposits=number(g.deposits)+n;g.depositCount=number(g.depositCount)+1;}
        else{g.withdrawals=number(g.withdrawals)-n;g.withdrawalCount=number(g.withdrawalCount)+1;}groups.set(k,g);}return [...groups.values()];}
      return rows.filter(r=>!reconView||r.reconciled);
    }
    if(view==='importDay')return (data.statementReport??[]).filter(r=>(allBanks||r.bank===data.bank)&&String(r.date).startsWith(importMonth)&&(!reconView||r.reconciled));
    if(view==='books')return (data.bookRows??[]).filter(r=>!r.reconciled);
    if(view==='statement')return (data.statementRows??[]).filter(r=>!r.reconciled);
    if(view==='manual')return (data.manualRows??[]).filter(r=>showReconciled||!r.reconciliation);
    if(view==='reconciled')return (data.manualRows??[]).filter(r=>!!r.reconciliation);
    return [];
  // bankRows is derived from data and display settings.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[data,view,countView,reconView,monthly,showZero,includePrinted,partyFilter,reconciledOnly,showReconciled,postMonth,importMonth,start,end,allBanks]);
  const activate=(index:number)=>{
    const r=reportRows[index] as Row|undefined;if(!r)return;
    if(view==='menu'){open(String(r.target));return;}
    if(view==='activities'){setBank(Number(r.target));setView('summary');setSelection(0);return;}
    if(view==='summary'&&r.target){setView(String(r.target));setSelection(0);return;}
    if(view==='register'){setBank(Number(r.bank));setView('registerDetail');setSelection(0);return;}
    if(view==='postdated'){setPostMonth(String(r.month));setView('postMonth');setSelection(0);return;}
    if(view==='imported'&&monthly){setImportMonth(String(r.date).slice(0,7));setView('importDay');setSelection(0);return;}
    setUndoReason('');setReviewMatch(false);
    if(view==='manual'){
      setBankDate(String(r.bankDate||end));if(!r.reconciliation){setEditing(Number(r.journal));return;}
    }
    setDetail(r);
  };
  const exportReport=()=>{if(!reportRows.length)return;const rows=reportRows as Row[];
    const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];
    const escape=(v:unknown)=>{let s=String(v??'');if(/^[=+@\t\r]/.test(s)||(/^-/.test(s)&&!/^-[\d.]+$/.test(s)))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const blob=new Blob(['\uFEFF'+[keys.map(escape).join(','),...rows.map(r=>keys.map(k=>escape(r[k])).join(','))].join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='banking-'+view+'.csv';a.click();URL.revokeObjectURL(url);
  };
  useEffect(()=>{const key=(e:KeyboardEvent)=>{
    if(document.querySelector('dialog[open]'))return;
    if(editing!==null&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();setEditing(null);return;}
    if(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable=true]')&&e.key!=='Escape')return;
    let action:(()=>void)|undefined;
    if(e.key==='Escape'||e.key.toLowerCase()==='q')action=back;
    else if(!tool&&e.key==='F2')action=period;
    else if(!tool&&e.key==='F3')action=onCompany;
    else if(!tool&&e.key==='F4')action=pickReport;
    else if(!tool&&e.key==='F5'&&['imported','activities'].includes(view))action=()=>view==='imported'?setReconView(v=>!v):setCountView(v=>!v);
    else if(!tool&&e.key==='F5'&&view==='summary')action=()=>{setBank(data?.bank);setView('reconciled');setSelection(0);};
    else if(!tool&&e.key==='F6'&&['imported','summary'].includes(view))action=()=>view==='imported'?setMonthly(v=>!v):openTool('payments');
    else if(!tool&&e.key==='F8'&&['printing','deposits','advice','manual'].includes(view))action=()=>view==='manual'?setShowReconciled(v=>!v):view==='advice'?setReconciledOnly(v=>!v):setIncludePrinted(v=>!v);
    else if(!tool&&e.key==='F12')action=()=>setModal('configure');
    else if(!tool&&e.key.toLowerCase()==='m'&&['summary','books','statement','imported','importDay'].includes(view))action=()=>startMatch();
    else if(!tool&&e.key.toLowerCase()==='r'&&['summary','activities','books','statement','imported','importDay'].includes(view))action=manual;
    else if(!tool&&view!=='match'&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      e.preventDefault();e.stopImmediatePropagation();
      const next=e.key==='Home'?0:e.key==='End'?Math.max(0,reportRows.length-1):Math.max(0,Math.min(reportRows.length-1,selection+(e.key==='ArrowDown'?1:-1)));
      setSelection(next);document.querySelector<HTMLElement>('[data-pb-index="'+next+'"]')?.focus();return;
    }else if(!tool&&e.key==='Enter'&&!(e.target instanceof HTMLButtonElement))action=()=>activate(selection);
    else if(!tool&&!e.altKey&&!e.ctrlKey&&!e.metaKey) {
      const shortcuts:Record<string,()=>void>={i:()=>openTool('import'),s:()=>openTool('smart'),c:()=>openTool('cheques'),
        d:()=>openTool('deposits'),a:()=>openTool('payments'),g:onGoTo,k:onCompany,e:exportReport,p:()=>window.print()};
      action=shortcuts[e.key.toLowerCase()];
    }
    if(action){e.preventDefault();e.stopImmediatePropagation();action();}
  };window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);});
  if(tool)return <div className="pb-tools"><button onClick={back}>← Banking</button>
    <FinanceBanking key={company+'-'+tool+'-'+bank} initialTab={tool} initialBank={bank} initialJournal={journal} company={company} asOf={end}
      accounts={accounts} parties={parties} canWrite={canWrite} canConfigure={canConfigure} onOpen={onOpen} onChanged={onChanged}/></div>;
  const side:[string,string,()=>void][]=[['F2','Period',period],['F3','Company',onCompany],['F4',view==='advice'?'Ledger':'Bank Ledger',pickReport]];
  if(view==='activities')side.push(['F5',countView?'Amount View':'Count View',()=>setCountView(v=>!v)]);
  if(view==='imported')side.push(['F5',reconView?'Data View':'Recon View',()=>setReconView(v=>!v)],['F6',monthly?'Daily':'Monthly',()=>setMonthly(v=>!v)]);
  if(view==='summary')side.push(['F5','View Reconciled',()=>{setBank(data?.bank);setView('reconciled');setSelection(0);}],['R','Manual Recon',manual],['F6','e-Payments',()=>openTool('payments')]);
  if(['summary','books','statement','imported','importDay'].includes(view))side.push(['M','Match Entries',()=>startMatch()]);
  if(view==='match')side.push(['I','Import Statement',()=>openTool('import')],['S','Smart Matching',()=>openTool('smart')]);
  if(view==='manual')side.push(['F8',showReconciled?'Unreconciled Only':'Incl Reconciled',()=>setShowReconciled(v=>!v)]);
  if(view==='printing'||view==='deposits')side.push(['F8',includePrinted?'Exclude Printed':'Incl Printed',()=>setIncludePrinted(v=>!v)]);
  if(view==='advice')side.push(['F8',reconciledOnly?'All Payments':'Reconciled Only',()=>setReconciledOnly(v=>!v)]);
  if(view==='activities'||view==='summary')side.push(['I','Import Statement',()=>openTool('import')],['S','Smart Matching',()=>openTool('smart')]);
  if(view==='printing'||view==='register'||view==='registerDetail')side.push(['C','Cheque Management',()=>openTool('cheques')]);
  if(view==='deposits')side.push(['D','Create Deposit Slip',()=>openTool('deposits')]);
  if(view==='advice')side.push(['A','Prepare Payment',()=>openTool('payments')]);
  side.push(['','Bank Accounts',()=>openTool('accounts')]);
  const cell=(r:Row,k:string)=>k.toLowerCase().includes('amount')||['books','bankOnly','balance'].includes(k)?money(r[k]):String(r[k]??'');
  let columns:[string,string][]=[];
  if(view==='activities')columns=[['name','Particulars'],['books','Available Only in Books'],['bankOnly','Available Only in Bank']];
  if(view==='register')columns=[['name','Particulars'],['available','Available Cheques'],['unreconciled','Unreconciled'],['reconciled','Reconciled'],['blank','Blank'],['cancelled','Cancelled'],['outOfPeriod','Out of Period'],['total','Total Cheques']];
  if(view==='printing'||view==='registerDetail')columns=[['voucherDate','Date'],['payee','Particulars'],['number','Instrument No.'],['date','Instrument Date'],['printed','Printed'],['amount','Amount'],['status','Status']];
  if(view==='imported'||view==='importDay')columns=view==='imported'&&monthly?[['date','Month'],['deposits','Deposit Amount'],['depositCount','Count'],['withdrawals','Withdrawal Amount'],['withdrawalCount','Count']]:
    [['date','Statement Date'],['bankName','Bank Ledger'],['description','Particulars'],['reference','Reference'],['amount','Amount'],['reconciled','Reconciled']];
  if(view==='postdated')columns=[['month','Month'],['received','Received Amount'],['receivedCount','Count'],['issued','Issued Amount'],['issuedCount','Count']];
  if(view==='postMonth')columns=[['date','Instrument Date'],['voucherDate','Voucher Date'],['party','Particulars'],['number','Instrument No.'],['direction','Type'],['amount','Amount']];
  if(view==='deposits')columns=[['date','Date'],['party','Particulars'],['number','Instrument No.'],['instrumentDate','Instrument Date'],['printed','Printed?'],['amount','Amount']];
  if(view==='advice')columns=[['date','Date'],['party','Particulars'],['bankName','Bank Name'],['kind','Vch Type'],['number','Vch No.'],['reconciled','Reconciled'],['printed','Printed'],['emailed','Emailed'],['amount','Amount']];
  if(view==='books'||view==='statement')columns=[['date','Date'],['number','Voucher No.'],['description','Particulars'],['party','Ledger'],['reference','Reference'],['amount','Amount']];
  if(view==='manual'||view==='reconciled')columns=[['date','Date'],['party','Particulars'],['kind','Vch Type'],['number','Vch No.'],['bankDate','Bank Date'],['amount','Amount']];
  const isAmount=(k:string)=>['books','bankOnly','amount','deposits','withdrawals','received','issued'].includes(k);
  return createPortal(<section className="prime-day-screen pb-screen" aria-label="Banking">
    <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div><nav>
      <button onClick={onCompany}>K: Company</button><button onClick={onGoTo}>G: Go To</button>
      <button onClick={exportReport}>E: Export</button><button onClick={()=>window.print()}>P: Print</button></nav></header>
    <div className="pd-title"><strong>{view==='menu'?'Gateway of AccountERP':view==='manual'?'Manual Bank Reconciliation':view==='match'?'Match Bank Entries':view==='importDay'?'Imported Bank Data':view==='reconciled'?'Reconciled Transactions':title[view]??(view==='books'?'Available Only in Books':'Available Only in Bank')}</strong>
      <b>{companyName}</b><button onClick={back} aria-label="Close banking view">×</button></div>
    <div className="pd-body"><main className="pb-main">
      {view==='menu'?<div className="pb-gateway"><div className="pb-company"><div><small>CURRENT PERIOD</small><b>{date(start)} to {date(end)}</b></div>
        <div><small>CURRENT DATE</small><b>{date(end)}</b></div><header>NAME OF COMPANY <span>DATE OF LAST ENTRY</span></header><strong>{companyName}</strong></div>
        <div className="pb-menu"><h2>Banking</h2>{menu.map(g=><div className="pb-menu-group" key={g.heading}><h3>{g.heading}</h3>
        {g.items.map(([label,target])=>{const i=entries.findIndex(e=>e[1]===target);return <button key={target} data-pb-index={i} className={selection===i?'pb-active':''}
          onFocus={()=>setSelection(i)} onPointerMove={e=>{if(e.movementX||e.movementY)setSelection(i);}} onClick={()=>open(target)}>{label}</button>;})}</div>)}
          <button className="pb-quit" onClick={back}>Quit</button></div></div>:
      <><div className="pb-period"><strong>{['activities','summary'].includes(view)?'Particulars':title[view]??'Particulars'}</strong>
        <span>{view==='advice'&&<b>{ledgers.find(l=>l.id===partyFilter)?.name??'All Items'} · </b>}
          {['summary','printing','postdated','deposits','registerDetail','books','statement','manual','reconciled','match'].includes(view)&&activeBank&&<b>{activeBank.name} · </b>}
          {['activities','summary'].includes(view)?'as at '+date(end):date(start)+' to '+date(end)}</span></div>
      {view==='activities'&&<div className="pb-subhead">Bank Reconciliation from {date(start)} · {countView?'Count View':'Amount View'}</div>}
      {error?<p role="alert">{error}</p>:!data?<p role="status">Loading…</p>:
        view==='match'?(data.bank?<PrimeBankMatch key={String(data.bank)} data={data} bank={data.bank} end={end} seed={matchSeed} canWrite={canWrite}
          onSaved={()=>{setMatchSeed({});setRevision(n=>n+1);}} onImport={()=>openTool('import')} onSmart={()=>openTool('smart')}/>:<p>No bank ledger selected.</p>):
        view==='summary'?<div className="pb-summary">{reportRows.map((r,i)=><button key={i} className={(r as Row).section?'pb-section ':''+(selection===i?'pb-active':'')}
          onFocus={()=>setSelection(i)} onClick={()=>activate(i)}><span>{String(r.name)}</span><small>{r.count==null?'':String(r.count)}</small><b>{r.amount==null?'':money(r.amount)}</b></button>)}</div>:
        <div className="pb-table"><div className="pb-row pb-head" style={{gridTemplateColumns:'repeat('+columns.length+', minmax(0,1fr))'}}>
          {columns.map(([k,label])=><strong key={k}>{label}</strong>)}</div>
          {reportRows.map((r,i)=>view==='manual'?<div key={String(r.journal)} role="row" tabIndex={0} data-pb-index={i}
            className={'pb-row '+(selection===i?'pb-active':'')} style={{gridTemplateColumns:'repeat('+columns.length+', minmax(0,1fr))'}}
            onFocus={()=>setSelection(i)} onClick={()=>{if(editing===null){setSelection(i);activate(i);}}}>
            {columns.map(([k])=><span key={k} className={isAmount(k)?'pb-num':''}>
              {k==='bankDate'&&editing===r.journal?<span className="pb-edit-date" onClick={e=>e.stopPropagation()}>
                <input autoFocus type="date" min={String(r.date)} value={bankDate} onChange={e=>setBankDate(e.target.value)}
                  onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();void saveManual(r);}}}/>
                <button disabled={!canWrite||saving||!bankDate} onClick={()=>void saveManual(r)}>Accept</button>
                <button onClick={()=>setEditing(null)}>Cancel</button></span>:
                k.toLowerCase().includes('date')?date(r[k]):cell(r,k)}</span>)}</div>:
          <button key={i} data-pb-index={i} className={'pb-row '+(selection===i?'pb-active':'')}
            style={{gridTemplateColumns:'repeat('+columns.length+', minmax(0,1fr))'}} onFocus={()=>setSelection(i)} onClick={()=>activate(i)}>
            {columns.map(([k])=><span key={k} className={isAmount(k)?'pb-num':''}>{view==='activities'&&countView&&['books','bankOnly'].includes(k)?String(k==='books'?bankRows[i]?.bookCount??0:bankRows[i]?.bankCount??0):isAmount(k)?money((r as Row)[k]):
              k.toLowerCase().includes('date')?date((r as Row)[k]):typeof (r as Row)[k]==='boolean'?((r as Row)[k]?'Yes':'No'):cell(r as Row,k)}</span>)}</button>)}
          {!reportRows.length&&<p className="pb-empty">No entries for this view and period.</p>}
          {view==='activities'&&<div className="pb-total">Grand Total <span>{countView?bankRows.reduce((n,b)=>n+number(b.bookCount),0):money(bankRows.reduce((n,b)=>n+number(b.books),0))}</span>
            <span>{countView?bankRows.reduce((n,b)=>n+number(b.bankCount),0):money(bankRows.reduce((n,b)=>n+number(b.bankOnly),0))}</span></div>}
        </div>}
      </>}
    </main></div>
    <aside className="pd-side">{side.map(([key,label,fn],i)=><button key={label} className={i===3?'pd-gap':''} onClick={fn}><kbd>{key?key+':':''}</kbd><span>{label}</span></button>)}</aside>
    <footer className="pd-footer"><button onClick={back}>Q: Quit</button><button onClick={pickReport}>F4: {view==='advice'?'Ledger':'Bank Ledger'}</button>
      <button className="pd-footer-config" onClick={()=>setModal('configure')}>F12: Configure</button></footer>
    {modal==='bank'&&<PrimeDialog compact title="Select Bank Ledger" focusFirstField onClose={()=>setModal(null)}>
      <label>Bank Ledger <input value={query} onChange={e=>{setQuery(e.target.value);setChoice(0);}} onKeyDown={e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setChoice(i=>Math.max(0,Math.min(choices.length-1,i+(e.key==='ArrowDown'?1:-1))));}
        if(e.key==='Enter'&&choices[choice]){e.preventDefault();chooseBank(choices[choice].id);}
      }}/></label><h3>List of Bank Ledgers</h3><div className="pb-choices">{choices.map((b,i)=><button key={b.id} className={i===choice?'pb-active':''} onClick={()=>chooseBank(b.id)}>{b.name}</button>)}</div>
      {!banks.length&&<p>No bank ledgers yet. Create one in Bank Accounts.</p>}
      <button onClick={()=>openTool('accounts')}>Create / configure bank account</button></PrimeDialog>}
    {modal==='period'&&<PrimeDialog compact title="Change Period" onClose={()=>setModal(null)}><form onSubmit={e=>{e.preventDefault();if(from<=through){onPeriod(from,through);setModal(null);}}}>
      <label>From <input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label>To <input type="date" required min={from} value={through} onChange={e=>setThrough(e.target.value)}/></label><button>Accept</button></form></PrimeDialog>}
    {modal==='ledger'&&<PrimeDialog compact title="Select Ledger" focusFirstField onClose={()=>setModal(null)}>
      <label>Name of Ledger <input value={query} onChange={e=>{setQuery(e.target.value);setChoice(0);}}/></label>
      <div className="pb-choices">{ledgers.filter(l=>l.name.toLowerCase().includes(query.toLowerCase())).map((l,i)=>
        <button key={l.id} className={i===choice?'pb-active':''} onClick={()=>{setPartyFilter(l.id);setModal(null);setSelection(0);}}>{l.name}</button>)}</div></PrimeDialog>}
    {modal==='configure'&&<PrimeDialog compact title="Banking Configuration" onClose={()=>setModal(null)}>
      <label><input type="checkbox" checked={showZero} onChange={e=>setShowZero(e.target.checked)}/> Show bank ledgers with zero activity</label>
      <button onClick={()=>setModal(null)}>Accept</button><button onClick={()=>openTool('accounts')}>Bank Accounts</button></PrimeDialog>}
    {detail&&<PrimeDialog compact title="Entry Details" onClose={()=>setDetail(null)}><dl>{Object.entries(detail).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{String(v??'')}</dd></div>)}</dl>
      {error&&<p role="alert">{error}</p>}
      {['books','statement','imported','importDay'].includes(view)&&!detail.reconciled&&<button onClick={()=>startMatch(detail,view==='books'?'books':'bank')}>Match this entry</button>}
      {['statement','imported','importDay'].includes(view)&&!!detail.reconciliation&&<div>
        <button onClick={()=>{if(detail.bank)setBank(Number(detail.bank));setReviewMatch(true);}}>Review bank reconciliation</button>
        {reviewMatch&&<div className="pb-match-review">{(()=>{
          const group=data?.matches?.find(m=>m.id===detail.reconciliation);
          if(!group)return <p>Loading reconciliation…</p>;
          return <><p>Bank date {date(group.bankDate)} · {String(group.actor)}</p>
            <p>Book entries: {(group.journalIds as number[]??[]).map(id=>String(data?.manualRows.find(r=>r.journal===id)?.number??id)).join(', ')||'None'}</p>
            <p>Bank rows: {(group.transactionIds as number[]??[]).map(id=>String(data?.statementRows.find(r=>r.id===id)?.reference||id)).join(', ')||'None'}</p></>;
        })()}</div>}
        {canConfigure&&<form onSubmit={e=>{e.preventDefault();if(undoReason)void undoMatch(undoReason);}}>
          <label>Reason for undoing the entire match <input required value={undoReason} onChange={e=>{if(detail.bank)setBank(Number(detail.bank));setUndoReason(e.target.value);}}/></label>
          <button disabled={saving||!undoReason||data?.bank!==Number(detail.bank??data?.bank)}>Undo reconciliation</button></form>}
      </div>}
      {view==='advice'&&<><button onClick={()=>void downloadDocument(detail,'advice')}>Download advice PDF</button>
        <button disabled={!canWrite} onClick={()=>void markAdvice('printed')}>Mark as printed</button>
        <label>Email used <input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <button disabled={!canWrite||!email} onClick={()=>void markAdvice('emailed')}>Record emailed</button></>}
      {view==='printing'&&<button disabled={!canWrite} onClick={()=>void downloadDocument(detail,'cheque')}>Print cheque PDF</button>}
      {['manual','reconciled'].includes(view)&&!!detail.reconciliation&&<button disabled={!canConfigure||saving} onClick={()=>void saveManual(detail,true)}>Undo reconciliation</button>}
      <button onClick={()=>setDetail(null)}>Close</button><button onClick={()=>{if(view==='advice')setBank(Number(detail.bank));if(view==='deposits')setJournal(Number(detail.journal));setDetail(null);openTool(view==='printing'||view==='registerDetail'?'cheques':view==='deposits'?'deposits':view==='advice'?'payments':'reconcile');}}>Open management</button></PrimeDialog>}
  </section>,document.body);
}
