import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { blankFilter, DayFilterEditor, matchesFilter, type DayFilter, type FilterField } from './DayBookFilter';
import type { DayBookDraft } from './DayBookDraft';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import './prime-day-book.css';

type Journal = { account: string; accountName: string; cash: boolean; partyName?: string; debit: string; credit: string };
export type DayBookVoucher = { id: number; number: string; date: string; kind: string; partyName?: string; notes?: string; items?:unknown;
  voucherType?:number|null;
  source?:string|null;costCategory?:number|null;costCentre?:number|null;cashClass?:string;voucherDetails?:Record<string,Record<string,string>>;
  draft?:DayBookDraft;
  allocations?:unknown; entryMode?:string; receiptMode?:string; purchaseMethod?:string; salePayment?:string;
  total?: unknown; currency?: string; fx?: unknown; voucherTypeName?: unknown; reversed?: unknown; reversalOf?: unknown; journal?: unknown };
type Voucher=DayBookVoucher;
type Company = {id:number;company:string};
type Account = {code:string;name:string};
type VoucherType = {id:number;name:string;base_kind:string};
type Modal = 'date'|'period'|'company'|'type'|'configure'|'filter'|'basis'|'view'|'exceptions'|'filter-details'|'save'|'columnar'|'saved'|'remove'|'cancel'|'delete'|null;
const types: Record<string,string> = { transfer:'Contra', payment:'Payment', receipt:'Receipt', journal:'Journal',
  'credit-note':'Credit Note', 'debit-note':'Debit Note', invoice:'Sales', bill:'Purchase', expense:'Expense',
  'stock-journal':'Stock Journal',physical:'Physical Stock',delivery:'Delivery Note','receipt-note':'Receipt Note',
  opening:'Opening', reverse:'Reversal','assign-cost':'Cost assignment' };
const dateLabel = (s:string) => {
  const d=new Date(s+'T12:00:00');
  return Number.isNaN(d.getTime())?s:d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'}).replaceAll(' ','-');
};
const amount=(v:unknown)=>Number(v||0).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const inputDate=(s:string)=>s.split('-').reverse().join('/');
const isoDate=(s:string)=>{
  const m=/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s.trim());
  if(!m)return '';
  const iso=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'), d=new Date(iso+'T12:00:00Z');
  return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:'';
};
const journal=(v:Voucher):Journal[]=>Array.isArray(v.journal)?v.journal as Journal[]:[];
// Match the correction rules enforced by the voucher-entry API.
const canCorrect=(v:Voucher)=>!v.draft&&!v.reversed&&!v.reversalOf&&!v.source&&!v.costCategory&&!v.costCentre&&
  (!v.cashClass||v.cashClass==='operating')&&(!Array.isArray(v.allocations)||!v.allocations.length)&&
  (v.kind==='journal'||(['transfer','payment','receipt'].includes(v.kind)&&journal(v).length===2));
const name=(v:Voucher)=>String(v.voucherTypeName||types[v.kind]||v.kind);
const order=['transfer','payment','receipt','journal','credit-note','debit-note','invoice','bill'];
const rank=(k:string)=>order.includes(k)?order.indexOf(k):order.length;
const columns=['Party name','Voucher type','Voucher number','Date','Narration','Quantity details','Item value'] as const;
type Column=typeof columns[number];
type EntryBasis='All Vouchers'|'Accounting Entries Only'|'Inventory Entries Only';
type ViewSettings={expanded:boolean;narration:boolean;kind:string;filter:DayFilter;columnar:boolean;columns:Column[];accounts:string[];
  basis?:EntryBasis;billwise?:boolean;inventory?:boolean;mode?:boolean;stripe?:boolean;sort?:string};
type SavedView={name:string;settings:ViewSettings;isDefault:boolean};
const storageKey=(company:string)=>'navapack-day-book-views:'+company;
function getViews(company:string):SavedView[]{
  try {const a=JSON.parse(localStorage.getItem(storageKey(company))||'[]');return Array.isArray(a)?a:[];}catch{return [];}
}

export function PrimeDayBook({company,companies,accounts,voucherTypes,documents,drafts,start,end,loading,canWrite,selectedId,onSelect,onPeriod,onSwitchCompany,onCompany,onTypes,onGoTo,onClose,onCreate,onDuplicate,onCorrect,onResume,onRefresh,onExport}:{
  company:string;companies:Company[];accounts:Account[];voucherTypes:VoucherType[];documents:Voucher[];drafts:DayBookDraft[];start:string;end:string;loading:boolean;canWrite:boolean;
  selectedId:number|null;onSelect:(id:number)=>void;
  onPeriod:(start:string,end:string)=>void;onSwitchCompany:(id:number)=>void;onCompany:()=>void;onTypes:()=>void;onGoTo:()=>void;onClose:()=>void;
  onCreate:(kind:string)=>void;onDuplicate:(voucher:DayBookVoucher)=>void;onCorrect:(voucher:DayBookVoucher)=>void;onResume:(draft:DayBookDraft)=>void;onRefresh:()=>Promise<void>;onExport:(rows:Record<string,unknown>[])=>void;
}){
  const [initial]=useState(()=>getViews(company).find(v=>v.isDefault)?.settings);
  const [modal,setModal]=useState<Modal>(null);
  const [from,setFrom]=useState(start),[through,setThrough]=useState(end),[error,setError]=useState('');
  const [kind,setKind]=useState(initial?.kind||''),[typeSearch,setTypeSearch]=useState(''),[companySearch,setCompanySearch]=useState('');
  const [typeIndex,setTypeIndex]=useState(0);
  const [selected,setSelected]=useState<number|null>(selectedId),[detail,setDetail]=useState<number|null>(null);
  const select=(id:number)=>{setSelected(id);onSelect(id);};
  const [marked,setMarked]=useState<number[]>([]),[removed,setRemoved]=useState<number[]>([]);
  const [expanded,setExpanded]=useState(initial?.expanded||false),[narration,setNarration]=useState(initial?.narration||false);
  const [basis,setBasis]=useState<EntryBasis>(initial?.basis||'All Vouchers');
  const [billwise,setBillwise]=useState(!!initial?.billwise),[inventory,setInventory]=useState(!!initial?.inventory);
  const [modeDetails,setModeDetails]=useState(!!initial?.mode),[stripe,setStripe]=useState(!!initial?.stripe);
  const [sort,setSort]=useState(initial?.sort||'Default');
  const [filter,setFilter]=useState<DayFilter>(initial?.filter||blankFilter),[draft,setDraft]=useState<DayFilter>(blankFilter);
  const [columnar,setColumnar]=useState(initial?.columnar||false),[columnFields,setColumnFields]=useState<Column[]>(initial?.columns||['Party name','Voucher type','Voucher number','Date']);
  const [columnAccounts,setColumnAccounts]=useState<string[]>(initial?.accounts||[]),[draftFields,setDraftFields]=useState<Column[]>([]),[draftAccounts,setDraftAccounts]=useState<string[]>([]);
  const [views,setViews]=useState(()=>getViews(company)),[viewName,setViewName]=useState('Day Book - My View'),[defaultView,setDefaultView]=useState(false);
  const [notice,setNotice]=useState(''),[exception,setException]=useState('');
  const [cancelReason,setCancelReason]=useState(''),[cancelDate,setCancelDate]=useState(end),[cancelling,setCancelling]=useState(false);
  useEffect(()=>{setViews(getViews(company));},[company]);
  const typeNames=useMemo(()=>{
    const map=new Map<string,string>();
    Object.entries(types).forEach(([k,n])=>map.set('kind:'+k,n));
    voucherTypes.forEach(t=>{if(types[t.base_kind]!==t.name)map.set('type:'+t.id,t.name);});
    return [...map.entries()].sort((a,b)=>a[1].localeCompare(b[1]));
  },[voucherTypes]);
  const typeName=(key:string)=>typeNames.find(([k])=>k===key)?.[1]||'All Items';
  const matchingTypes=typeNames.filter(([,n])=>n.toLowerCase().includes(typeSearch.trim().toLowerCase()));
  const typeChoices=typeSearch.trim()?matchingTypes:[['','All Items'] as [string,string],...matchingTypes];
  const allDocuments=useMemo<Voucher[]>(()=>[...documents,...drafts.map(d=>({id:-d.id,number:String(d.formState.number||'Draft '+d.id),
    date:d.date,kind:d.kind,notes:String((d.formState.f as Record<string,unknown>|undefined)?.narration||''),draft:d}))],[documents,drafts]);
  const matchesType=(v:Voucher)=>!kind||(kind.startsWith('kind:')?v.kind===kind.slice(5)&&(!v.voucherTypeName||v.voucherTypeName===types[v.kind]):String(v.voucherTypeName)===typeName(kind));
  const rows=useMemo(()=>allDocuments.filter(v=>{
    if(removed.includes(v.id)||!matchesType(v))return false;
    const stockKind=['stock-journal','physical','delivery','receipt-note'].includes(v.kind);
    const hasInventory=stockKind||(v.entryMode==='item'&&Array.isArray(v.items)&&v.items.length>0);
    if(basis==='Inventory Entries Only'&&!hasInventory)return false;
    if(basis==='Accounting Entries Only'&&stockKind)return false;
    if(exception==='Reversed Vouchers'&&!v.reversed)return false;
    if(exception==='Reversal Vouchers'&&!v.reversalOf)return false;
    if(exception==='Cancelled Vouchers'&&v.draft?.status!=='cancelled')return false;
    if(exception==='Optional Vouchers'&&v.draft?.status!=='optional')return false;
    if(exception==='Post-Dated Vouchers'&&v.draft?.status!=='post-dated')return false;
    const all=[v.number,v.partyName,v.notes,name(v),...journal(v).map(j=>j.accountName)].join(' ');
    const fields:Record<FilterField,string>={'Any Field':all,Particulars:[v.partyName,...journal(v).map(j=>j.accountName)].join(' '),
      'Voucher Type':name(v),'Voucher Number':v.number,Narration:v.notes||'',Amount:String(v.total||0),Date:v.date};
    return matchesFilter(filter,fields);
  }).slice().sort((a,b)=>sort==='Voucher Number'?a.number.localeCompare(b.number,undefined,{numeric:true})||a.id-b.id:
    sort==='Date (Descending)'?b.date.localeCompare(a.date)||rank(a.kind)-rank(b.kind)||a.id-b.id:
    a.date.localeCompare(b.date)||rank(a.kind)-rank(b.kind)||a.id-b.id),
  // Type names are derived from the supplied voucher types.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [allDocuments,kind,removed,filter,exception,typeNames,basis,sort]);
  const active=rows.find(v=>v.id===selected)??rows[0], opened=allDocuments.find(v=>v.id===detail);
  const alter=(v:Voucher)=>{
    select(v.id);
    if(canWrite&&v.draft&&v.draft.status!=='cancelled'){onResume(v.draft);return;}
    if(canWrite&&canCorrect(v)){onCorrect(v);return;}
    setDetail(v.id);
  };
  const open=(m:Modal)=>{
    setError('');setNotice('');
    if(m==='date'||m==='period'){setFrom(inputDate(m==='date'?end:start));setThrough(inputDate(end));}
    if(m==='type'){setTypeSearch('');setTypeIndex(0);}
    if(m==='company')setCompanySearch('');
    if(m==='filter')setDraft(JSON.parse(JSON.stringify(filter)) as DayFilter);
    if(m==='columnar'){setDraftFields([...columnFields]);setDraftAccounts([...columnAccounts]);}
    if(m==='save'){setViewName('Day Book - My View');setDefaultView(false);}
    if(m==='cancel'){setCancelReason('');setCancelDate(active?.date||end);}
    setModal(m);
  };
  const close=()=>{if(modal){setModal(null);setError('');}else if(detail!==null)setDetail(null);else onClose();};
  const particulars=(v:Voucher)=>{
    const lines=journal(v),cash=lines.find(j=>j.cash),party=lines.find(j=>j.partyName);
    if(v.kind==='invoice'&&cash)return cash;
    if(v.kind==='receipt')return party||cash||lines[0];
    if(v.kind==='payment'&&party)return party;
    return lines.find(j=>Number(j.debit)>0)||lines[0];
  };
  const valueOf=(v:Voucher,account:string)=>{
    const lines=journal(v).filter(j=>j.account===account);
    return lines.reduce((n,j)=>n+Number(j.debit)-Number(j.credit),0);
  };
  const columnValue=(v:Voucher,c:Column)=>{
    const items=Array.isArray(v.items)?v.items as {quantity:string;unit:string;net:string}[]:[];
    if(c==='Party name')return v.partyName||'';
    if(c==='Voucher type')return name(v);
    if(c==='Voucher number')return v.number;
    if(c==='Date')return dateLabel(v.date);
    if(c==='Narration')return v.notes||'';
    if(c==='Quantity details')return items.map(i=>i.quantity+' '+i.unit).join(', ');
    return items.length?amount(items.reduce((n,i)=>n+Number(i.net||0),0)):'';
  };
  const selectType=(key:string)=>{setKind(key);setSelected(null);setModal(null);};
  const applyView=(v:SavedView)=>{
    const s=v.settings;setExpanded(!!s.expanded);setNarration(!!s.narration);setKind(s.kind||'');setFilter(s.filter||blankFilter());
    setBasis(s.basis||'All Vouchers');setBillwise(!!s.billwise);setInventory(!!s.inventory);setModeDetails(!!s.mode);setStripe(!!s.stripe);setSort(s.sort||'Default');
    setColumnar(!!s.columnar);setColumnFields(s.columns||[]);setColumnAccounts(s.accounts||[]);setException('');setModal(null);
  };
  const saveView=()=>{
    const n=viewName.trim();if(!n){setError('Enter a view name.');return;}
    const settings:ViewSettings={expanded,narration,kind,filter,columnar,columns:columnFields,accounts:columnAccounts,
      basis,billwise,inventory,mode:modeDetails,stripe,sort};
    const next=[...views.filter(v=>v.name!==n).map(v=>defaultView?{...v,isDefault:false}:v),{name:n,settings,isDefault:defaultView}];
    try{localStorage.setItem(storageKey(company),JSON.stringify(next));setViews(next);setModal(null);setNotice('View saved in this browser.');}
    catch{setError('Unable to save this view in this browser.');}
  };
  const reset=()=>{setKind('');setFilter(blankFilter());setException('');setRemoved([]);setMarked([]);setSelected(null);};
  const hasFilter=filter.rows.some(r=>r.value.trim());
  const total=rows.reduce((n,v)=>n+Number(v.total||0),0);
  const toggleMark=()=>{if(active)setMarked(a=>a.includes(active.id)?a.filter(id=>id!==active.id):[...a,active.id]);};
  const duplicate=()=>{if(active&&!active.draft&&canWrite&&['transfer','payment','receipt','journal'].includes(active.kind))onDuplicate(active);};
  const cancelDraft=async(d:DayBookDraft)=>{
    try{await api.post('/accounting/voucher-entry/',{action:'cancel-draft',draftId:d.id});setDetail(null);await onRefresh();setNotice('Unposted voucher cancelled.');}
    catch(e){setError(financeErrorMessage(e));}
  };
  const reverseVoucher=async()=>{
    if(!active||active.draft||!cancelReason.trim()||cancelling)return;
    setCancelling(true);setError('');
    try{
      await api.post('/accounting/commands/',{commandId:crypto.randomUUID(),kind:'reverse',document:active.id,
        number:'REV-'+crypto.randomUUID().slice(0,12),date:cancelDate,notes:cancelReason});
      setModal(null);setDetail(null);await onRefresh();setNotice('Voucher reversed with an audit entry.');
    }catch(e){setError(financeErrorMessage(e));}finally{setCancelling(false);}
  };
  const keyHandler=(e:KeyboardEvent)=>{
    if(document.querySelector('dialog[open]')||document.querySelector('.gold-go-to'))return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}
    if(modal){
      if(modal==='filter'&&['F5','F6','F7'].includes(e.key)){
        e.preventDefault();e.stopImmediatePropagation();const mode=({'F5':'Basic','F6':'Multi','F7':'Advanced'} as const)[e.key as 'F5'|'F6'|'F7'];
        setDraft(d=>({...d,mode,rows:mode==='Basic'?[d.rows[0]]:d.rows}));return;
      }
      if(/^F\d+$/.test(e.key)){e.preventDefault();e.stopImmediatePropagation();}return;
    }
    if(opened){e.stopImmediatePropagation();return;}
    if(e.altKey&&e.key==='F2'){e.preventDefault();e.stopImmediatePropagation();open('period');return;}
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if((e.key==='Enter'||e.key===' ')&&e.target instanceof HTMLButtonElement&&!e.target.closest('.pd-table-wrap'))return;
    const actions:Record<string,()=>void>={F2:()=>open('date'),F3:()=>open('company'),F4:()=>open('type'),F12:()=>open('configure'),
      B:()=>{if(!kind)open('basis');},H:()=>open('view'),J:()=>open('exceptions'),L:()=>open('save'),F:()=>open('filter'),
      E:()=>{if(hasFilter)open('filter-details');},K:()=>open('company'),Q:onClose,A:()=>{if(canWrite)onCreate(kind.startsWith('kind:')?kind.slice(5):'journal');},
      Enter:()=>{if(active)alter(active);},' ':toggleMark,'2':duplicate,I:addVoucher,G:onGoTo,P:()=>window.print(),
      F8:()=>{if(kind)open('columnar');},R:()=>{if(active)open('remove');},U:()=>setRemoved([]),
      X:()=>{if(active&&canWrite)open('cancel');},D:()=>{if(active&&canWrite)open('delete');}};
    const k=e.key.length===1?e.key.toUpperCase():e.key;
    if(actions[k]){e.preventDefault();e.stopImmediatePropagation();actions[k]();return;}
    if(/^F([5-9]|10|11)$/.test(k)){e.preventDefault();e.stopImmediatePropagation();return;}
    if(['ArrowDown','ArrowUp','Home','End'].includes(k)){
      e.preventDefault();e.stopImmediatePropagation();const i=rows.findIndex(v=>v.id===active?.id);
      const n=k==='Home'?0:k==='End'?rows.length-1:Math.max(0,Math.min(rows.length-1,i+(k==='ArrowDown'?1:-1)));
      if(rows[n]){select(rows[n].id);document.getElementById('day-voucher-'+rows[n].id)?.scrollIntoView({block:'nearest'});}
    }
  };
  useEffect(()=>{window.addEventListener('keydown',keyHandler,true);return()=>window.removeEventListener('keydown',keyHandler,true);});
  const add=()=>{if(canWrite)onCreate(kind.startsWith('kind:')?kind.slice(5):'journal');};
  function addVoucher(){add();}
  return createPortal(<section className="prime-day-screen" aria-label="Day Book">
    <header className="pd-header"><div className="pd-brand">NavaPack <small>Accounting</small></div>
      <button className="pd-find" onClick={()=>open('filter')}>Find vouchers and transactions</button>
      <nav><button onClick={()=>open('company')}>K: Company</button><button onClick={onGoTo}>G: Go To</button>
        <button onClick={()=>onExport(rows.map(v=>({date:v.date,type:name(v),number:v.number,amount:v.total,currency:v.currency})))}>E: Export</button>
        <button onClick={()=>window.print()}>P: Print</button></nav></header>
    <div className="pd-title"><strong>Day Book</strong><b>{company}</b><button onClick={onClose} aria-label="Close Day Book">×</button></div>
    <div className="pd-body"><section className={'pd-main'+(stripe?' pd-striped':'')} aria-label="Day Book vouchers">
      <div className="pd-period">{exception|| (kind?'List of '+typeName(kind)+' Vouchers':'Day Book')} <b>For {start===end?dateLabel(end):dateLabel(start)+' to '+dateLabel(end)}</b></div>
      {(kind||hasFilter||exception)&&<div className="pd-tags">{kind&&<button onClick={()=>setKind('')}>{typeName(kind)} ×</button>}
        {hasFilter&&<button onClick={()=>setFilter(blankFilter())}>Filter ×</button>}{exception&&<button onClick={()=>setException('')}>{exception} ×</button>}</div>}
      <div className="pd-table-wrap"><table data-custom-search className={columnar?'pd-columnar':''}><thead><tr>
        {columnar?<>{columnFields.map(c=><th key={c}>{c}</th>)}{columnAccounts.map(c=><th key={c}>{accounts.find(a=>a.code===c)?.name||c}</th>)}</>:<>
        <th>Date</th><th>Particulars</th><th>Vch Type</th><th>Vch No.</th><th>Debit<br/>Amount</th><th>Credit<br/>Amount</th></>}</tr></thead>
        <tbody>{rows.map(v=>{const j=particulars(v),debit=Number(j?.debit||0),credit=Number(j?.credit||0);
          return <tr key={v.id} id={'day-voucher-'+v.id} className={active?.id===v.id?'pd-active':''} onClick={()=>select(v.id)} onDoubleClick={()=>alter(v)}>
            {columnar?<>{columnFields.map(c=><td key={c}>{columnValue(v,c)}</td>)}
              {columnAccounts.map(c=>{const n=valueOf(v,c);return <td key={c}>{n?amount(Math.abs(n))+(n>0?' Dr':' Cr'):''}</td>;})}</>:<>
            <td>{dateLabel(v.date)}</td><td><button onClick={()=>alter(v)}>{marked.includes(v.id)?'✓ ':''}{v.draft?'('+v.draft.status+') ':v.reversed?'(reversed) ':''}{(!j?.cash&&j?.partyName)||j?.accountName||v.partyName||(v.draft?'Unposted voucher':'Company account')}</button>
              {expanded&&<div className="pd-expanded">{journal(v).map((l,i)=><div key={i}>{l.accountName} · {Number(l.debit)?amount(l.debit)+' Dr':amount(l.credit)+' Cr'}</div>)}</div>}
              {billwise&&Array.isArray(v.allocations)&&v.allocations.map((a,i)=><div key={i} className="pd-expanded">{String(a.billNumber)} · {amount(a.amount)}</div>)}
              {inventory&&Array.isArray(v.items)&&v.items.map((i,n)=><div key={n} className="pd-expanded">{String(i.description||i.item||'Item')} · {String(i.quantity)} {String(i.unit)}</div>)}
              {modeDetails&&<div className="pd-expanded">{v.receiptMode||v.purchaseMethod||v.salePayment||''}</div>}
              {narration&&v.notes&&<div className="pd-expanded">{v.notes}</div>}</td><td>{name(v)}</td><td>{v.number}</td>
            <td>{debit?amount(debit):''}</td><td>{!debit&&credit?amount(credit):''}</td></>}</tr>;
        })}</tbody></table>{loading?<p className="pd-empty">Loading vouchers…</p>:!rows.length&&<p className="pd-empty">No vouchers for this period.</p>}</div>
      {kind&&rows.length>0&&<div className="pd-total">Total: <b>{amount(total)}</b></div>}
      {notice&&<p role="status" className="pd-notice">{notice}</p>}
    </section><aside className="pd-side" aria-label="Day Book options">
      <button onClick={()=>open('date')}><kbd>F2:</kbd> <span>Date</span></button>
      <button onClick={()=>open('company')}><kbd>F3:</kbd> <span>Company</span></button>
      <button onClick={()=>open('type')}><kbd>F4:</kbd> <span>Voucher Type</span></button><div className="pd-side-space"/>
      <button onClick={()=>open('period')}><kbd>Alt+F2:</kbd> <span>Period</span></button>
      <button disabled><kbd>F5:</kbd></button><button disabled><kbd>F6:</kbd></button><button disabled><kbd>F7:</kbd></button>
      <button disabled={!kind} onClick={()=>open('columnar')}><kbd>F8:</kbd> <span>Columnar</span></button>
      <button disabled><kbd>F9:</kbd></button><button disabled><kbd>F10:</kbd></button>
      <button className="pd-gap" disabled={!!kind} onClick={()=>open('basis')}><kbd>B:</kbd> <span>Basis of Values</span></button>
      <button onClick={()=>open('view')}><kbd>H:</kbd> <span>Change View</span></button>
      <button onClick={()=>open('exceptions')}><kbd>J:</kbd> <span>Exception Reports</span></button>
      <button onClick={()=>open('save')}><kbd>L:</kbd> <span>Save View</span></button>
      <button className="pd-gap" onClick={()=>open('filter')}><kbd>F:</kbd> <span>Apply Filter</span></button>
      <button disabled={!hasFilter} onClick={()=>open('filter-details')}><kbd>E:</kbd> <span>Filter Details</span></button>
    </aside></div>
    <footer className="pd-footer"><button onClick={close}>Q: Quit</button><button disabled={!active} onClick={()=>active&&alter(active)}>Enter: {active&&canWrite&&(canCorrect(active)||(active.draft&&active.draft.status!=='cancelled'))?'Alter':'View'}</button>
      <button disabled={!active} onClick={toggleMark}>Space: Select</button><button disabled={!canWrite} onClick={add}>A: Add Vch</button>
      <button disabled={!canWrite||!active||!!active.draft||!['transfer','payment','receipt','journal'].includes(active.kind)} onClick={duplicate}>2: Duplicate Vch</button>
      <button disabled={!canWrite} onClick={add}>I: Insert Vch</button>
      <button disabled={!canWrite||!active} onClick={()=>open('delete')}>D: Delete</button>
      <button disabled={!canWrite||!active} onClick={()=>open('cancel')}>X: Cancel Vch</button>
      <button disabled={!active} onClick={()=>open('remove')}>R: Remove Line</button><button disabled={!removed.length} onClick={()=>setRemoved([])}>U: Restore Line</button>
      <button className="pd-footer-config" onClick={()=>open('configure')}>F12: Configure</button></footer>
    {opened&&!modal&&<div className="pd-voucher-view" aria-label="Voucher details">
      <header><strong>{name(opened)} Voucher · {opened.number}</strong><button onClick={close}>Esc: Back</button></header>
      <div className="pd-voucher-meta"><span>Date <b>{dateLabel(opened.date)}</b></span>
        <span>Party / Account <b>{opened.partyName||'—'}</b></span><span>Currency <b>{opened.currency||'—'}</b></span>
        {opened.draft&&<span>Status <b>{opened.draft.status}</b></span>}</div>
      {Array.isArray(opened.items)&&opened.items.length>0&&<table className="pd-detail-table"><thead><tr>
        <th>Particulars</th><th>Quantity</th><th>Rate</th><th>Per</th><th>Tax</th><th>Value</th></tr></thead>
        <tbody>{(opened.items as {id?:number;description?:string;quantity?:string;price?:string;unit?:string;tax?:string;net?:string}[]).map((line,i)=><tr key={line.id??i}>
          <td>{line.description||'Item'}</td><td>{line.quantity}</td><td>{amount(line.price)}</td><td>{line.unit}</td>
          <td>{amount(line.tax)}</td><td>{amount(line.net)}</td></tr>)}</tbody></table>}
      {!!journal(opened).length&&<table className="pd-detail-table"><thead><tr><th>Particulars</th><th>Debit</th><th>Credit</th></tr></thead>
        <tbody>{journal(opened).map((j,i)=><tr key={i}><td>{(!j.cash&&j.partyName)||j.accountName}</td>
          <td>{Number(j.debit)?amount(j.debit):''}</td><td>{Number(j.credit)?amount(j.credit):''}</td></tr>)}</tbody></table>}
      <p className="pd-voucher-narration">Narration: {opened.notes||'—'}</p>
      {!opened.draft&&<p className="pd-voucher-narration">Total: <b>{amount(opened.total)} {opened.currency}</b></p>}
      <footer><button onClick={close}>Back to Day Book</button>
        {canWrite&&opened.draft&&opened.draft.status!=='cancelled'&&<button onClick={()=>opened.draft&&onResume(opened.draft)}>Alter voucher</button>}
        {canWrite&&canCorrect(opened)&&<button onClick={()=>onCorrect(opened)}>Correct voucher</button>}
        {canWrite&&opened.draft&&opened.draft.status!=='cancelled'&&<button onClick={()=>open('cancel')}>Cancel voucher</button>}
      </footer>
    </div>}
    {modal&&<div className="pd-shade"><div className="pd-dialog" role="dialog" aria-modal="true" aria-label={modal}>
      {(modal==='date'||modal==='period')&&<form onSubmit={e=>{e.preventDefault();const a=isoDate(from),b=modal==='date'?a:isoDate(through);
        if(!a||!b||a>b){setError('Enter a valid date or date range.');return;}onPeriod(a,b);setModal(null);}}>
        <h2>{modal==='date'?'Change Date':'Change Period'}</h2>
        <label>{modal==='date'?'Date':'From'} <input autoFocus required value={from} onChange={e=>setFrom(e.target.value)}/></label>
        {modal==='period'&&<label>To <input required value={through} onChange={e=>setThrough(e.target.value)}/></label>}
        {error&&<p role="alert">{error}</p>}<button>Accept</button><button type="button" onClick={close}>Cancel</button></form>}
      {modal==='company'&&<><h2>Change Company</h2><label>Company <input autoFocus value={companySearch} onChange={e=>setCompanySearch(e.target.value)}/></label>
        <h3>List of Companies</h3><button onClick={()=>{setModal(null);onCompany();}}>Create / Manage Company</button>
        {companies.filter(c=>c.company.toLowerCase().includes(companySearch.toLowerCase())).map(c=><button key={c.id} onClick={()=>{setModal(null);onSwitchCompany(c.id);}}>{c.company===company?'♦ ':''}{c.company}</button>)}
        <button onClick={close}>Cancel</button></>}
      {modal==='type'&&<><h2>Change Voucher Type</h2><label>Name of Voucher Type <input autoFocus value={typeSearch} onChange={e=>{setTypeSearch(e.target.value);setTypeIndex(0);}}
        role="combobox" aria-expanded="true" aria-controls="day-book-type-list" aria-activedescendant={typeChoices.length?'day-book-type-'+typeIndex:undefined}
        onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const i=Math.max(0,Math.min(typeChoices.length-1,typeIndex+(e.key==='ArrowDown'?1:-1)));setTypeIndex(i);document.getElementById('day-book-type-'+i)?.scrollIntoView({block:'nearest'});}
          if(e.key==='Enter'){e.preventDefault();if(typeChoices[typeIndex])selectType(typeChoices[typeIndex][0]);}}}/></label>
        <h3>Voucher Types</h3>{!typeSearch&&<button disabled={!canWrite} onClick={()=>{setModal(null);onTypes();}}>Create</button>}
        <div id="day-book-type-list" className="pd-type-list" role="listbox" aria-label="Voucher Types">
        {typeChoices.map(([k,n],i)=><button key={k} id={'day-book-type-'+i} role="option" aria-selected={typeIndex===i} className={typeIndex===i?'pd-type-active':''}
          onMouseMove={()=>setTypeIndex(i)} onClick={()=>selectType(k)}>{kind===k?'♦ ':''}{n}</button>)}
        {!typeChoices.length&&<p>No matching voucher types.</p>}</div>
        <button onClick={close}>Cancel</button></>}
      {modal==='filter'&&<DayFilterEditor value={draft} onChange={setDraft} onApply={()=>{setFilter(draft);setModal(null);}} onClose={close}/>}
      {modal==='filter-details'&&<><h2>Filter Details</h2><p>{filter.mode} Filter</p>{filter.rows.filter(r=>r.value).map((r,i)=><p key={i}>{r.field} · {r.condition} · {r.value}</p>)}
        <button onClick={()=>open('filter')}>Edit filter</button><button onClick={()=>{setFilter(blankFilter());setModal(null);}}>Remove filter</button><button onClick={close}>Close</button></>}
      {modal==='configure'&&<><h2>Configuration</h2>
        <label>Show Narrations <input type="checkbox" checked={narration} onChange={e=>setNarration(e.target.checked)}/></label>
        <label>Format of Report <select value={expanded?'Detailed':'Condensed'} onChange={e=>setExpanded(e.target.value==='Detailed')}><option>Condensed</option><option>Detailed</option></select></label>
        <label>Show Bill-wise details <input type="checkbox" checked={billwise} onChange={e=>setBillwise(e.target.checked)}/></label>
        <label>Show Inventory details <input type="checkbox" checked={inventory} onChange={e=>setInventory(e.target.checked)}/></label>
        <label>Show Mode of Payment / Receipt <input type="checkbox" checked={modeDetails} onChange={e=>setModeDetails(e.target.checked)}/></label>
        <label>Sorting Method <select value={sort} onChange={e=>setSort(e.target.value)}><option>Default</option><option>Date (Descending)</option><option>Voucher Number</option></select></label>
        <label>Enable Stripe View <input type="checkbox" checked={stripe} onChange={e=>setStripe(e.target.checked)}/></label><button onClick={close}>Accept</button></>}
      {modal==='basis'&&<><h2>Basis of Values</h2><label>Type of Voucher entries
        <select value={basis} onChange={e=>setBasis(e.target.value as EntryBasis)}>{(['Accounting Entries Only','All Vouchers','Inventory Entries Only'] as EntryBasis[]).map(b=><option key={b}>{b}</option>)}</select></label>
        <button onClick={close}>Accept</button></>}
      {modal==='view'&&<><h2>Change View</h2><button onClick={()=>{setColumnar(false);setModal(null);}}>Day Book</button>
        <button onClick={()=>open('columnar')}>Columnar</button><button onClick={()=>open('saved')}>Saved Views</button><button onClick={close}>Cancel</button></>}
      {modal==='columnar'&&<form onSubmit={e=>{e.preventDefault();setColumnFields(draftFields);setColumnAccounts(draftAccounts.filter(Boolean));setColumnar(true);setModal(null);}}>
        <h2>Columnar Register Alteration</h2><p>For: {typeName(kind)}</p>
        {columns.map(c=><label key={c}><input type="checkbox" checked={draftFields.includes(c)} onChange={e=>setDraftFields(a=>e.target.checked?[...a,c]:a.filter(x=>x!==c))}/> Show {c}</label>)}
        <h3>Ledger amount columns</h3>{[...draftAccounts,''].map((c,i)=><label key={i}>Account <select value={c} onChange={e=>{const a=[...draftAccounts];a[i]=e.target.value;setDraftAccounts(a.filter(Boolean));}}>
          <option value="">Select account</option>{accounts.filter(a=>a.code===c||!draftAccounts.includes(a.code)).map(a=><option key={a.code} value={a.code}>{a.name}</option>)}</select></label>)}
        <button>Accept</button><button type="button" onClick={close}>Cancel</button></form>}
      {modal==='exceptions'&&<><h2>Exception Reports</h2><h3>List of Exception Reports</h3>
        {['Optional Vouchers','Cancelled Vouchers','Post-Dated Vouchers','Reversed Vouchers','Reversal Vouchers'].map(x=><button key={x} onClick={()=>{setException(x);setModal(null);}}>{x}</button>)}
        <button onClick={close}>Cancel</button></>}
      {modal==='save'&&<form onSubmit={e=>{e.preventDefault();saveView();}}><h2>Save View</h2>
        <label>Name <input autoFocus value={viewName} onChange={e=>setViewName(e.target.value)} required/></label>
        <label><input type="checkbox" checked={defaultView} onChange={e=>setDefaultView(e.target.checked)}/> Set this as default view for the report</label>
        {!!views.length&&<button type="button" onClick={()=>open('saved')}>Choose saved view</button>}
        {error&&<p role="alert">{error}</p>}<button>Accept</button><button type="button" onClick={close}>Cancel</button></form>}
      {modal==='saved'&&<><h2>Saved Views</h2>{views.length?views.map(v=><button key={v.name} onClick={()=>applyView(v)}>{v.name}{v.isDefault?' (Default)':''}</button>):<p>No saved views.</p>}<button onClick={close}>Cancel</button></>}
      {modal==='remove'&&<><h2>Remove Line?</h2><p>Hide this voucher from the current view. The posted voucher remains in the books.</p>
        <button onClick={()=>{if(active)setRemoved(a=>[...a,active.id]);setModal(null);}}>Yes</button><button onClick={close}>No</button></>}
      {modal==='delete'&&<><h2>Delete Voucher</h2><p>Posted vouchers are retained for the accounting audit trail. Use Cancel Voucher to reverse an eligible posting.</p><button onClick={close}>Close</button></>}
      {modal==='cancel'&&active&&<>{active.draft?<><h2>Cancel unposted voucher?</h2>
        <button onClick={()=>active.draft&&void cancelDraft(active.draft)}>Yes</button><button onClick={close}>No</button>{error&&<p role="alert">{error}</p>}</>:
        <form onSubmit={e=>{e.preventDefault();void reverseVoucher();}}><h2>Cancel Voucher</h2>
          <p>This creates a reversing entry and preserves the original voucher.</p>
          <label>Reversal date <input type="date" required min={active.date} value={cancelDate} onChange={e=>setCancelDate(e.target.value)}/></label>
          <label>Reason <input required value={cancelReason} onChange={e=>setCancelReason(e.target.value)}/></label>
          {error&&<p role="alert">{error}</p>}<button disabled={cancelling||!!active.reversed||!!active.reversalOf}>Confirm reversal</button><button type="button" onClick={close}>Cancel</button>
        </form>}</>}
    </div></div>}
  </section>,document.body);
}
