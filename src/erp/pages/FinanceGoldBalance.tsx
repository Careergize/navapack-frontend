import { useEffect, useMemo, useState } from 'react';
import { formatDisplayDate } from '../lib/formatDisplayDate';
import './prime-profit-loss.css';
import { standardParents, controlGroups } from './primeGroupHierarchy';

type Row=Record<string,unknown>;
type Group={name:string;parent:string;kind:string};
type Item={name:string;value:number;opening:number;group?:string;code?:string;openingDr?:number;openingCr?:number;closingDr?:number;closingCr?:number};
const fmt=(n:number)=>Math.abs(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export function FinanceGoldBalance({company,date,start,accounts,groups,trial,retained,onLedger,onPeriod,onCompany,onExit,onProfit}:{
  company:string;date:string;start:string;currency:string;accounts:Row[];groups:Row[];trial:Row[];retained:string;
  onLedger:(code:string)=>void;onPeriod:(a:string,b:string)=>void;onCompany:()=>void;onExit:()=>void;onProfit:()=>void;
}) {
  const [path,setPath]=useState<string[]>([]),[side,setSide]=useState<0|1>(0),[index,setIndex]=useState(0);
  const [ledgerWise,setLedgerWise]=useState(false),[monthly,setMonthly]=useState(false);
  const [dialog,setDialog]=useState(''),[from,setFrom]=useState(start),[to,setTo]=useState(date);
  const [hidden,setHidden]=useState<string[]>([]);
  const groupMap=useMemo(()=>new Map(groups.map(g=>[String(g.name),{name:String(g.name),parent:String(g.parent||standardParents[String(g.name)]||''),kind:String(g.kind)} as Group])),[groups]);
  const displayAccounts=accounts.map(a=>{
    const code=String(a.code).split(':').at(-1)||'', mapped=controlGroups[code];
    return mapped&&['Assets','Liabilities'].includes(String(a.group))&&groupMap.has(mapped)?{...a,group:mapped}:a;
  });
  const root=(name:string)=>{
    let n=name;const seen=new Set<string>();
    while(groupMap.has(n)&&!seen.has(n)){seen.add(n);const p=groupMap.get(n)!.parent;if(!p||['Assets','Liabilities','Equity'].includes(p))break;n=p;}
    return n;
  };
  const belongs=(a:Row,g:string)=>{
    let n=String(a.group||'Ungrouped');const seen=new Set<string>();
    while(n&&!seen.has(n)){if(n===g)return true;seen.add(n);n=groupMap.get(n)?.parent||'';}return false;
  };
  const current=path.at(-1);
  const sum=(rows:Row[],sign:number)=>({value:rows.reduce((n,a)=>n+Number(a.balance)*sign,0),opening:rows.reduce((n,a)=>n+Number(a.opening||0)*sign,0),
    openingDr:rows.reduce((n,a)=>n+Math.max(0,Number(a.opening||0)),0),openingCr:rows.reduce((n,a)=>n+Math.max(0,-Number(a.opening||0)),0),
    closingDr:rows.reduce((n,a)=>n+Math.max(0,Number(a.balance)),0),closingCr:rows.reduce((n,a)=>n+Math.max(0,-Number(a.balance)),0)});
  const makeRows=(rows:Row[],sign:number,group?:string):Item[]=>{
    if(ledgerWise&&group)return rows.map(a=>({name:String(a.name),code:String(a.code),...sum([a],sign)}));
    const direct=!group?rows.filter(a=>['Assets','Liabilities','Equity','Ungrouped'].includes(String(a.group||'Ungrouped'))):[];
    if(direct.length)rows=rows.filter(a=>!direct.includes(a));
    const names=new Set<string>();
    for(const a of rows){let n=String(a.group||'Ungrouped');if(!group)n=root(n);
      else if(n!==group){const seen=new Set<string>();while(groupMap.get(n)?.parent!==group&&groupMap.get(n)?.parent&&!seen.has(n)){seen.add(n);n=groupMap.get(n)!.parent;} }
      names.add(n);}
    return [...names].sort().map(n=>{
      const members=rows.filter(a=>n===group?String(a.group||'Ungrouped')===n:belongs(a,n)||String(a.group||'Ungrouped')===n);
      if(n===group)return {name:n,...sum(members,sign),code:members.length===1?String(members[0].code):undefined};
      return {name:n,group:n,...sum(members,sign)};
    }).concat(direct.map(a=>({name:String(a.name),code:String(a.code),...sum([a],sign)}))).filter(r=>r.value!==0||r.opening!==0);
  };
  const assets=displayAccounts.filter(a=>a.kind==='asset'),sources=displayAccounts.filter(a=>a.kind==='equity'||a.kind==='liability');
  const sourceTotal=sources.reduce((n,a)=>n-Number(a.balance),Number(retained));
  const assetTotal=assets.reduce((n,a)=>n+Number(a.balance),0),difference=assetTotal-sourceTotal;
  const prior=trial.filter(a=>a.kind==='income'||a.kind==='expense').reduce((n,a)=>n-Number(a.opening||0),0);
  const base=[makeRows(sources,-1),makeRows(assets,1)];
  if(Number(retained)||prior)base[0].push({name:'Profit & Loss A/c',value:Number(retained),opening:prior});
  if(Math.abs(difference)>.005)base[difference>0?0:1].push({name:'Difference in opening balances',value:Math.abs(difference),opening:Math.abs(difference)});
  const detail=current?makeRows(displayAccounts.filter(a=>belongs(a,current)||String(a.group)===current),side===0?-1:1,current):[];
  const visible=(current?[detail]:base).map(rows=>rows.filter(r=>!hidden.includes(r.name)));
  const active=visible[current?0:side]??[];
  const expand=(r?:Item)=>{
    if(!r)return;
    if(r.code){onLedger(r.code);return;}
    if(r.group&&r.group!==current){setPath(p=>[...p,r.group!]);setIndex(0);setLedgerWise(false);setMonthly(false);}
    else if(r.name==='Profit & Loss A/c'){onProfit();}
  };
  const back=()=>{if(dialog){setDialog('');return;}if(path.length){setPath(p=>p.slice(0,-1));setIndex(0);setMonthly(false);setLedgerWise(false);}else onExit();};
  const action=(key:string)=>{
    if(key==='F2'){setFrom(start);setTo(date);setDialog('Period');}
    else if(key==='F3')onCompany();
    else if(key==='F4'&&current)setDialog('Group');
    else if(key==='F5'&&current){setLedgerWise(v=>!v);setIndex(0);}
    else if(key==='F12')setDialog('Configure');
    else if(key==='r'&&active[index]){setHidden(h=>[...h,active[index].name]);setIndex(0);}
    else if(key==='u')setHidden([]);
    else if(key==='h')setDialog('Change View');
    else return false;
    return true;
  };
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back();return;}
      if(dialog||e.target instanceof HTMLInputElement)return;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setIndex(i=>Math.max(0,Math.min(active.length-1,i+(e.key==='ArrowDown'?1:-1))));}
      else if(!current&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();setSide(e.key==='ArrowLeft'?0:1);setIndex(0);}
      else if(e.key==='Enter'){e.preventDefault();expand(active[index]);}
      else if(action(e.key.length===1?e.key.toLowerCase():e.key)){e.preventDefault();e.stopImmediatePropagation();}
    };
    window.addEventListener('keydown',handler,true);return()=>window.removeEventListener('keydown',handler,true);
  });
  const row=(r:Item,i:number,s:0|1)=><div key={r.name+(r.code||'')} className={'ppr-line ppr-link'+((current?index===i:side===s&&index===i)?' ppr-selected':'')} onClick={()=>{setSide(s);setIndex(i);expand(r);}}>
    <span>{r.name}</span><b>{fmt(r.value)}</b></div>;
  const total=Math.max(assetTotal,sourceTotal);
  return <div className="ppr-screen" role="region" aria-label="Balance Sheet">
    <header className="ppr-top"><div className="ppr-brand">NavaPack<small>Accounting</small></div><nav><button onClick={()=>action('F3')}>K: Company</button><button onClick={()=>action('h')}>H: Change View</button><button onClick={()=>window.print()}>P: Print</button></nav></header>
    <div className="ppr-body"><main className="ppr-main">
      <div className="ppr-title"><b>{current?'Group Summary':'Balance Sheet'}</b><strong>{company}</strong><button onClick={back}>×</button></div>
      {current?<><div className="ppr-heading"><b>{current}</b><div><strong>{company}</strong><span>as at {formatDisplayDate(date)}</span></div></div>
      <div className="ppr-balance-grid ppr-balance-groups"><span/><b>Opening Balance</b><b>Closing Balance</b></div>
        <div className="ppr-balance-grid ppr-detail-head"><b>Particulars</b><b>Debit</b><b>Credit</b><b>Debit</b><b>Credit</b></div>
        <div className="ppr-drill">{visible[0].map((r,i)=><div key={r.name} className={'ppr-balance-grid'+(index===i?' ppr-selected':'')} onClick={()=>{setIndex(i);expand(r);}}>
          <span>{r.name}</span>{[r.openingDr,r.openingCr,r.closingDr,r.closingCr].map((v,j)=><b key={j}>{v?fmt(v):''}</b>)}</div>)}</div>
        <div className="ppr-balance-grid ppr-detail-total"><b>Grand Total</b>{(['openingDr','openingCr','closingDr','closingCr'] as const).map(k=>{const v=visible[0].reduce((n,r)=>n+(r[k]||0),0);return <b key={k}>{v?fmt(v):''}</b>;})}</div></>:
      <div className="ppr-columns">{base.map((_,s)=><section className="ppr-column" key={s}>
        <div className="ppr-heading"><b>{s===0?'Liabilities':'Assets'}</b><div><strong>{company}</strong><span>as at {formatDisplayDate(date)}</span></div></div>
        <div className="ppr-lines">{visible[s].map((r,i)=><div key={r.name}>{row(r,i,s as 0|1)}{r.name==='Profit & Loss A/c'&&<div style={{paddingLeft:20,fontStyle:'italic'}}>
          <div className="ppr-line"><span>Opening Balance</span><b>{prior?fmt(prior):''}</b></div><div className="ppr-line"><span>Current Period</span><b>{fmt(Number(retained)-prior)}</b></div></div>}</div>)}</div>
        <div className="ppr-bottom"><b>T o t a l</b><b>{fmt(total)}</b></div>
      </section>)}</div>}
      <footer className="ppr-footer"><button onClick={back}>Q: Quit</button><button onClick={()=>expand(active[index])}>Enter: Expand</button><button onClick={()=>action('r')}>R: Remove Line</button><button onClick={()=>action('u')}>U: Restore Line</button></footer>
    </main><aside className="ppr-side">{[['F2','Period'],['F3','Company'],['F4',current?'Group':''],['F5',current?(ledgerWise?'Group-wise':'Ledger-wise'):''],['F6',''],['F7',''],['F8',''],['F9',''],['F10',''],['h','Change View'],['F12','Configure']].map(([k,l])=><button key={k} className="ppr-shortcut" disabled={!l} onClick={()=>action(k)}><kbd>{k.toUpperCase()}</kbd><span>{l}</span></button>)}</aside></div>
    {dialog&&<div className="ppr-shade"><div className="ppr-dialog" role="dialog"><h3>{dialog}</h3>
      {dialog==='Period'?<form onSubmit={e=>{e.preventDefault();if(from<=to){onPeriod(from,to);setDialog('');setPath([]);}}}><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)} required/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)} required/></label><button>Accept</button></form>:
       dialog==='Group'?Array.from(groupMap.keys()).filter(n=>!['Assets','Liabilities','Equity'].includes(n)).map(n=><button key={n} onClick={()=>{setPath([n]);setDialog('');setIndex(0);}}>{n}</button>):
       dialog==='Profit & Loss'?<p>Current period: {fmt(Number(retained)-prior)} · Opening balance: {fmt(prior)}</p>:
       <><button onClick={()=>{setLedgerWise(v=>!v);setDialog('');}}>{ledgerWise?'Group-wise':'Ledger-wise'}</button><button onClick={()=>{setHidden([]);setDialog('');}}>Restore all lines</button></>}
      <button onClick={()=>setDialog('')}>Esc: Close</button></div></div>}
  </div>;
}
