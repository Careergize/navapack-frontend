import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import './prime-stock-summary.css';

type Balance={quantity:string|null;value:string;rate:string|null};
type Measures={opening:Balance;inward:Balance;outward:Balance;closing:Balance;profit:string;unit:string;grossOutward:string;consumption:string;sales:string};
type Product=Measures&{id:number;name:string;alias:string;groupId:number|null;categoryId:number|null;hasBalance:boolean};
type Group=Measures&{id:number;name:string;alias:string;parent_id:number|null;hasBalance:boolean};
type Period=Measures&{start:string;end:string};
type Voucher={id:number;date:string;number:string;kind:string;inward:Balance;outward:Balance;closing:Balance};
type Report={company:string;currency:string;fiscalMonth:number;products:Product[];groups:Group[];categories:Group[];total:Measures;periods:Period[];vouchers:Voucher[]};
type View='group'|'item'|'category';
type Frequency=''|'daily'|'weekly'|'fortnightly'|'monthly'|'quarterly'|'half-yearly';
type Comparison={start:string;end:string};
type Section='opening'|'inward'|'outward'|'closing';
type Config={quantity:boolean;rate:boolean;value:boolean;opening:boolean;inward:boolean;outward:boolean;closing:boolean;zero:boolean;profit:boolean;stripe:boolean;aliases:boolean};
const defaults:Config={quantity:true,rate:true,value:true,opening:false,inward:false,outward:false,closing:true,zero:false,profit:false,stripe:false,aliases:false};
const labels:Record<Section,string>={opening:'Opening Balance',inward:'Inwards',outward:'Outwards',closing:'Closing Balance'};
const sections:Section[]=['opening','inward','outward','closing'];
const frequencies:Frequency[]=['daily','weekly','fortnightly','monthly','quarterly','half-yearly'];
const fmt=(v:string|null|undefined,decimals=2)=>v==null||Number(v)===0?'':Number(v).toLocaleString('en-IN',{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
const qty=(v:string|null,unit:string)=>v==null||Number(v)===0?'':Number(v).toLocaleString('en-IN',{maximumFractionDigits:6})+(unit?' '+unit:'');
const dateLabel=(s:string)=>{const [y,m,d]=s.split('-');return d&&m?Number(d)+'-'+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m)-1]+'-'+y.slice(2):s;};
const cap=(s:string)=>s.replace(/(^|-)(\w)/g,(_,a:string,b:string)=>(a?' ':'')+b.toUpperCase());
const periodName=(p:Period,f:Frequency)=>f==='monthly'?dateLabel(p.start).split('-')[1]:dateLabel(p.start)+(p.start===p.end?'':' – '+dateLabel(p.end));
const csvCell=(v:unknown)=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
const sumDecimal=(values:(string|null)[],places:number)=>{
  const scale=10n**BigInt(places);
  const total=values.reduce<bigint>((sum,v)=>{
    if(!v)return sum;
    const negative=v.startsWith('-'),[whole,fraction='']=(negative?v.slice(1):v).split('.');
    const n=BigInt(whole||'0')*scale+BigInt((fraction+'0'.repeat(places)).slice(0,places)||'0');
    return sum+(negative?-n:n);
  },0n);
  const abs=total<0n?-total:total;
  return (total<0n?'-':'')+String(abs/scale)+'.'+String(abs%scale).padStart(places,'0');
};
const visibleTotal=(rows:(Product|Group|Period)[],frequency:Frequency):Measures=>{
  const units=new Set(rows.filter(r=>sections.some(k=>Number(r[k].quantity||0)!==0)).map(r=>r.unit));
  const unit=units.size===1?[...units][0]:'';
  const balances={} as Record<Section,Balance>;
  for(const k of sections){
    const source=frequency&&k==='opening'?rows.slice(0,1):frequency&&k==='closing'?rows.slice(-1):rows;
    const quantity=units.size===1&&source.every(r=>r[k].quantity!==null)?sumDecimal(source.map(r=>r[k].quantity),6):null;
    const value=sumDecimal(source.map(r=>r[k].value),2);
    balances[k]={quantity,value,rate:quantity&&Number(quantity)?String(Number(value)/Number(quantity)):null};
  }
  return {...balances,unit,profit:sumDecimal(rows.map(r=>r.profit),2),grossOutward:sumDecimal(rows.map(r=>r.grossOutward),2),
    consumption:sumDecimal(rows.map(r=>r.consumption),2),sales:sumDecimal(rows.map(r=>r.sales),2)};
};
const fiscalRange=(date:string,month:number)=>{
  const [year,m]=date.split('-').map(Number),first=year-(m<month?1:0);
  const start=`${first}-${String(month).padStart(2,'0')}-01`;
  const end=new Date(Date.UTC(first+1,month-1,0)).toISOString().slice(0,10);
  return {start,end};
};

export function PrimeStockSummary({companyName,company,start:initialStart,end:initialEnd,onExit,onCompany,onMaster}:{
  companyName:string;company:number;start:string;end:string;onExit:()=>void;onCompany:()=>void;onMaster:(view:string)=>void;
}) {
  const [start,setStart]=useState(initialStart),[end,setEnd]=useState(initialEnd);
  const [draftStart,setDraftStart]=useState(start),[draftEnd,setDraftEnd]=useState(end);
  const [view,setView]=useState<View>('group'),[frequency,setFrequency]=useState<Frequency>('');
  const [config,setConfig]=useState<Config>(defaults),[dialog,setDialog]=useState<'period'|'group'|'views'|'config'|'filter'|'basis'|'valuation'|'help'|'saved'|'columns'|'exceptions'|null>(null);
  const [scope,setScope]=useState<{type:'group'|'category';id:number;name:string}[]>([]);
  const [report,setReport]=useState<Report|null>(null),[error,setError]=useState(''),[selected,setSelected]=useState(0);
  const [filter,setFilter]=useState(''),[draftFilter,setDraftFilter]=useState(''),[hidden,setHidden]=useState<Set<string>>(new Set());
  const [detail,setDetail]=useState<Product|null>(null),[voucherPeriod,setVoucherPeriod]=useState<Comparison|null>(null);
  const [fiscalMonth,setFiscalMonth]=useState(1),[periodBack,setPeriodBack]=useState<Comparison|null>(null);
  const [picked,setPicked]=useState(''),[pickSearch,setPickSearch]=useState('');
  const [draftConfig,setDraftConfig]=useState<Config>(defaults);
  const [saved,setSaved]=useState(false),[valuation,setValuation]=useState('Default');
  const [columns,setColumns]=useState<Comparison[]>([]),[columnReports,setColumnReports]=useState<Report[]>([]);
  const [columnMode,setColumnMode]=useState<'new'|'alter'|'delete'|'auto'>('new');
  const [columnIndex,setColumnIndex]=useState(0),[columnStart,setColumnStart]=useState(start),[columnEnd,setColumnEnd]=useState(end);
  const sequence=useRef(0),list=useRef<HTMLDivElement>(null),catalog=useRef<Report|null>(null);
  const current=scope.at(-1);
  useEffect(()=>{
    const n=++sequence.current;setError('');setReport(null);
    const range=voucherPeriod??(frequency==='monthly'?fiscalRange(end,fiscalMonth):{start,end});
    const params:Record<string,string>={...range};
    for(const s of scope)params[s.type]=String(s.id);
    if(detail)params.item=String(detail.id);
    if(voucherPeriod)params.vouchers='1';
    else if(frequency)params.interval=frequency;
    api.get<Report>('/accounting/stock-summary/',{params}).then(r=>{if(sequence.current===n){setReport(r.data);setFiscalMonth(r.data.fiscalMonth);if(!detail)catalog.current=r.data;}})
      .catch(e=>{if(sequence.current===n)setError(financeErrorMessage(e));});
    return()=>{sequence.current++;};
  },[company,start,end,frequency,scope,detail,voucherPeriod,fiscalMonth]);
  useEffect(()=>{
    let active=true;
    setColumnReports([]);
    if(!columns.length){setColumnReports([]);return;}
    const params:Record<string,string>={};
    for(const s of scope)params[s.type]=String(s.id);
    Promise.all(columns.map(c=>api.get<Report>('/accounting/stock-summary/',{params:{...params,...c}})))
      .then(res=>{if(active)setColumnReports(res.map(r=>r.data));})
      .catch(e=>{if(active){setColumnReports([]);setError(financeErrorMessage(e));}});
    return()=>{active=false;};
  },[company,columns,scope]);
  const changeView=(v:View)=>{setView(v);setFrequency('');setSelected(0);setHidden(new Set());setDialog(null);};
  const toggleFrequency=(f:Frequency)=>{setFrequency(frequency===f?'':f);setSelected(0);setDialog(null);};
  const masters=view==='category'?report?.categories??[]:report?.groups??[];
  const keyOf=(r:Product|Group|Period)=>'id' in r?('groupId' in r?'item:':'master:')+r.id:'period:'+r.start;
  const hasBalance=(r:Product|Group|Period)=>config.zero||('hasBalance' in r?r.hasBalance:sections.some(k=>Number(r[k].quantity||0)!==0||Number(r[k].value)!==0));
  const rows:(Product|Group|Period)[]=!report?[]:frequency?report.periods:view==='item'?report.products:
    [...masters.filter(m=>m.parent_id===(current?.type===(view==='group'?'group':'category')?current.id:null)),
      ...report.products.filter(p=>(view==='group'?p.groupId:p.categoryId)===
        (current?.type===(view==='group'?'group':'category')?current.id:null))];
  const visible=rows.filter(r=>(frequency||hasBalance(r))&&!hidden.has(keyOf(r))&&(!filter||('name' in r?r.name:periodName(r,frequency)).toLowerCase().includes(filter.toLowerCase())))
    .sort((a,b)=>frequency?('start' in a&&'start' in b?a.start.localeCompare(b.start):0):('name' in a&&'name' in b?a.name.localeCompare(b.name):0));
  const selectedRow=visible[selected];
  const shown=sections.filter(k=>frequency&&!voucherPeriod?(['inward','outward','closing'] as Section[]).includes(k):config[k]||(k==='outward'&&config.profit));
  const rateVisible=config.rate&&!frequency;
  const metrics:(keyof Balance)[]=[...(config.quantity?['quantity' as const]:[]),...(rateVisible?['rate' as const]:[]),...(config.value?['value' as const]:[])];
  const activeColumns=frequency?[]:columns;
  const columnCount=shown.length*metrics.length+(config.profit&&!frequency?3:0)+activeColumns.length*metrics.length;
  const gridStyle={gridTemplateColumns:'minmax(180px,1fr) '+(columnCount?`repeat(${columnCount}, var(--ss-col))`:'')};
  const total=report&&(filter||hidden.size?visibleTotal(visible,frequency):report.total);
  const comparisonRow=(r:Product|Group|Period,index:number):Measures|undefined=>{
    if(!('id' in r))return undefined;
    const data=columnReports[index];
    return ('groupId' in r?data?.products:view==='category'?data?.categories:data?.groups)?.find(x=>x.id===r.id);
  };
  const openColumn=(mode:'new'|'alter'|'delete'|'auto')=>{
    setColumnMode(mode);setColumnIndex(0);
    const c=mode==='alter'?columns[0]:undefined;
    setColumnStart(c?.start??start);setColumnEnd(c?.end??end);setDialog('columns');
  };
  const saveColumn=(e:FormEvent)=>{
    e.preventDefault();
    if(columnMode==='delete'){setColumns(c=>c.filter((_,i)=>i!==columnIndex));setDialog(null);return;}
    if(columnStart>columnEnd){setError('The start date must precede the end date.');return;}
    if(columnMode==='auto'){
      const result:Comparison[]=[];
      const endDate=new Date(columnEnd+'T00:00:00Z');
      let cursor=new Date(columnStart+'T00:00:00Z');
      while(cursor<=endDate&&result.length<12){
        const last=new Date(Date.UTC(cursor.getUTCFullYear(),cursor.getUTCMonth()+1,0));
        result.push({start:cursor.toISOString().slice(0,10),end:(last<endDate?last:endDate).toISOString().slice(0,10)});
        cursor=new Date(last.getTime()+86400000);
      }
      setColumns(result);
    }else if(columnMode==='alter')setColumns(c=>c.map((x,i)=>i===columnIndex?{start:columnStart,end:columnEnd}:x));
    else setColumns(c=>[...c,{start:columnStart,end:columnEnd}]);
    setDialog(null);
  };
  const drill=async(r:Product|Group|Period)=>{
    if('start' in r){
      if(detail){setVoucherPeriod({start:r.start,end:r.end});setSelected(0);return;}
      setPeriodBack({start,end});setStart(r.start);setEnd(r.end);setFrequency('');setSelected(0);return;
    }
    if('groupId' in r){
      setDetail(r);setFrequency('monthly');setSelected(0);
    }else{setScope(s=>[...s,{type:view==='category'?'category':'group',id:r.id,name:r.name}]);setSelected(0);}
  };
  const back=()=>{
    if(dialog){setDialog(null);return;}
    if(voucherPeriod){setVoucherPeriod(null);setSelected(0);return;}
    if(detail){setDetail(null);setFrequency('');setSelected(0);setError('');return;}
    if(frequency){setFrequency('');setSelected(0);return;}
    if(periodBack){setStart(periodBack.start);setEnd(periodBack.end);setPeriodBack(null);setSelected(0);return;}
    if(scope.length){setScope(s=>s.slice(0,-1));setSelected(0);return;}
    onExit();
  };
  const openPeriod=()=>{setDraftStart(start);setDraftEnd(end);setDialog('period');};
  const openGroup=()=>{setPicked(detail?String(detail.id):String(current?.id??''));setPickSearch('');setDialog('group');};
  const openConfig=()=>{setDraftConfig(config);setDialog('config');};
  const pickRows=(detail?catalog.current?.products??[]:catalog.current?.groups??[]).slice().sort((a,b)=>a.name.localeCompare(b.name));
  const matchingPicks=pickRows.filter(p=>p.name.toLowerCase().includes(pickSearch.toLowerCase()));
  const acceptPick=()=>{
    if(detail){const p=pickRows.find(p=>String(p.id)===picked);if(p&&'groupId' in p){setDetail(p);setVoucherPeriod(null);setFrequency('monthly');}}
    else{const g=pickRows.find(g=>String(g.id)===picked);setScope(g?[{type:'group',id:g.id,name:g.name}]:[]);setView('group');setFrequency('');}
    setSelected(0);setDialog(null);
  };
  const toggleProfit=()=>setConfig(c=>({...c,profit:!c.profit}));
  const savePeriod=(e:FormEvent)=>{e.preventDefault();if(draftStart>draftEnd){setError('The start date must precede the end date.');return;}setStart(draftStart);setEnd(draftEnd);setPeriodBack(null);setDialog(null);setSelected(0);};
  const exportReport=()=>{
    const data=[['Particulars',...shown.flatMap(k=>metrics.map(m=>labels[k]+' '+m)),...(config.profit?['Gross profit']:[])],
      ...visible.map(r=>['name' in r?r.name:periodName(r,frequency),...shown.flatMap(k=>metrics.map(m=>r[k][m]??'')),...(config.profit?[r.profit]:[])])];
    const blob=new Blob(['\uFEFF'+data.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='stock-summary.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if(e.defaultPrevented)return;
      if(e.key==='Escape'){e.preventDefault();back();return;}
      if(dialog){
        if(dialog==='group'&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();const choices=['',...matchingPicks.map(p=>String(p.id))];setPicked(choices[Math.max(0,Math.min(choices.length-1,choices.indexOf(picked)+(e.key==='ArrowDown'?1:-1)))]);}
        else if(e.ctrlKey&&e.key.toLowerCase()==='a'){e.preventDefault();if(dialog==='config'){setConfig(draftConfig);setDialog(null);}else if(dialog==='group')acceptPick();else document.querySelector<HTMLFormElement>('.ss-popup form')?.requestSubmit();}
        return;
      }
      if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
      const actions:Record<string,()=>void>={F2:openPeriod,F3:onCompany,F4:openGroup,
        F5:()=>{if(!frequency)changeView(view==='item'?'group':'item');},F6:()=>{if(!frequency)toggleFrequency('monthly');},
        F7:toggleProfit,F8:()=>{if(!frequency)setDialog('valuation');},F12:openConfig,
        F1:()=>setDialog('help'),g:()=>setDialog('views'),k:onCompany,y:openPeriod,
        h:()=>setDialog('views'),f:()=>{setDraftFilter(filter);setDialog('filter');},b:()=>setDialog('basis'),
        j:()=>setDialog('exceptions'),l:()=>setDialog('saved'),e:exportReport,p:()=>window.print(),
        c:()=>{if(!frequency&&columns.length<12)openColumn('new');},
        a:()=>{if(!frequency&&columns.length)openColumn('alter');},
        d:()=>{if(!frequency&&columns.length)openColumn('delete');},
        n:()=>{if(!frequency)openColumn('auto');}};
      const action=actions[e.key]??actions[e.key.toLowerCase()];
      if(action){e.preventDefault();action();return;}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setSelected(i=>Math.max(0,Math.min(visible.length-1,i+(e.key==='ArrowDown'?1:-1))));}
      else if(e.key==='Enter'&&selectedRow&&!voucherPeriod){e.preventDefault();void drill(selectedRow);}
      else if(e.key.toLowerCase()==='q'){e.preventDefault();back();}
      else if(e.key.toLowerCase()==='r'&&selectedRow){e.preventDefault();setHidden(h=>new Set([...h,keyOf(selectedRow)]));setSelected(0);}
      else if(e.key.toLowerCase()==='u'){e.preventDefault();setHidden(new Set());}
    };
    window.addEventListener('keydown',handler,true);return()=>window.removeEventListener('keydown',handler,true);
  });
  useEffect(()=>{list.current?.querySelector('[data-active="true"]')?.scrollIntoView({block:'nearest'});},[selected,view,frequency]);
  const sideButton=(key:string,label:string,fn:()=>void,disabled=false)=><button key={key} disabled={disabled} onClick={fn}><u>{key}</u><span>{label}</span></button>;
  const title=voucherPeriod?'Stock Item Vouchers':detail?'Stock Item Monthly Summary':frequency?'Stock Group Summary':view==='category'?'Stock Category Summary':view==='item'?'Stock Group Summary':'Stock Summary';
  const groupOnly=!frequency&&view!=='item'&&!current&&visible.length>0&&visible.every(r=>'parent_id' in r);
  const profitCells=(r:Measures)=>[r.consumption,r.profit,Number(r.sales)?String(Number(r.profit)*100/Number(r.sales)):null];
  const displayName=(r:Product|Group|Period)=>'name' in r?(config.aliases&&r.alias?r.name+' ('+r.alias+')':r.name):periodName(r,frequency);
  return <div className="ss-screen" role="region" aria-label="Stock Summary">
    <header className="ss-header"><div className="ss-brand">NavaPack<small>Accounting</small></div>
      <button className="ss-search" onClick={()=>{setDraftFilter(filter);setDialog('filter');}}>Find particulars in this report</button>
      <nav><button onClick={onCompany}><u>K</u>: Company</button><button onClick={openPeriod}><u>Y</u>: Data</button>
        <button onClick={()=>setDialog('views')}><u>G</u>: Go To</button><button onClick={exportReport}><u>E</u>: Export</button>
        <button onClick={()=>window.print()}><u>P</u>: Print</button><button onClick={()=>setDialog('help')}>F1: Help</button></nav></header>
    <div className="ss-body"><main className="ss-main">
      <div className="ss-title"><b>{title}</b><strong>{report?.company??companyName}</strong><button onClick={back}>×</button></div>
      {voucherPeriod?<div className="ss-voucher-caption"><b>Stock Item:</b> {detail?.name}<strong>{dateLabel(voucherPeriod.start)} to {dateLabel(voucherPeriod.end)}</strong></div>:<div className="ss-table-header">
        <div className="ss-particulars">P a r t i c u l a r s</div>
        <div className="ss-columns-head" style={{width:`calc(var(--ss-col) * ${Math.max(1,columnCount)})`}}>{(detail||current)&&<i>{detail?.name??current?.name}</i>}<b>{report?.company??companyName}</b><span>For {dateLabel(start)}{start!==end?' to '+dateLabel(end):''}</span>
          <div className="ss-heading-grid">{shown.map(k=><div className="ss-head-section" style={{width:`calc(var(--ss-col) * ${metrics.length+(k==='outward'&&config.profit&&!frequency?3:0)})`}} key={k}><div>{labels[k]}</div>
            <section>{metrics.map(m=><span key={m}>{cap(m)}</span>)}{k==='outward'&&config.profit&&!frequency&&<><span>Consumption</span><span>Gross Profit</span><span>Perc %</span></>}</section></div>)}
            {activeColumns.map((c,i)=><div className="ss-head-section" style={{width:`calc(var(--ss-col) * ${metrics.length})`}} key={'col'+i}><div>{dateLabel(c.end)}</div><section>{metrics.map(m=><span key={m}>{cap(m)}</span>)}</section></div>)}</div>
        </div>
      </div>}
      {error&&<p className="ss-error" role="alert">{error}</p>}
      {voucherPeriod?<div className="ss-vouchers ss-list">
        <div className="ss-voucher-grid ss-voucher-head"><b>Date</b><b>Particulars</b><b>Vch Type</b><b>Vch No.</b><b>Inwards</b><b>Outwards</b><b>Closing</b></div>
        {report&&detail&&<><div className="ss-voucher-grid"><span>{dateLabel(voucherPeriod.start)}</span><b>Opening Balance</b><span/><span/><span/><span/><span>{qty(report.total.opening.quantity,detail.unit)}　{fmt(report.total.opening.value)}</span></div>
        {report.vouchers.map(v=><div className="ss-voucher-grid" key={v.id}><span>{dateLabel(v.date)}</span><span>{cap(v.kind)}</span><span>{cap(v.kind)}</span><span>{v.number}</span>
          {(['inward','outward','closing'] as const).map(k=><span key={k}>{qty(v[k].quantity,detail.unit)}　{fmt(v[k].value)}</span>)}</div>)}</>}
      </div>:
        <div className="ss-list" ref={list}>
          {frequency&&report&&<div className="ss-row ss-opening-row" style={gridStyle}><span>Opening Balance</span>{shown.flatMap(k=>metrics.map(m=><span className="ss-num" key={k+m}>{k==='closing'?(m==='quantity'?qty(report.total.opening.quantity,report.total.unit):fmt(report.total.opening[m])):''}</span>))}</div>}
          {visible.map((r,i)=><div key={keyOf(r)} data-active={i===selected} className={'ss-row'+(i===selected?' ss-active':'')+(config.stripe&&i%2?' ss-stripe':'')} style={gridStyle}
            onClick={()=>setSelected(i)} onDoubleClick={()=>void drill(r)}>
            <span>{displayName(r)}</span>{shown.flatMap(k=>metrics.map(m=><span className="ss-num" key={k+m}>
              {m==='quantity'?('parent_id' in r?'':qty(r[k].quantity,r.unit)):m==='rate'&&'parent_id' in r?'':fmt(k==='outward'&&m==='value'&&config.profit&&!frequency?r.grossOutward:r[k][m])}</span>))}
            {config.profit&&!frequency&&profitCells(r).map((v,i)=><span className="ss-num" key={'profit'+i}>{fmt(v)}</span>)}
            {activeColumns.flatMap((_,i)=>metrics.map(m=>{const value=comparisonRow(r,i);return <span className="ss-num" key={'col'+i+m}>{!value?'':m==='quantity'?('parent_id' in r?'':qty(value.closing.quantity,value.unit)):m==='rate'&&'parent_id' in r?'':fmt(value.closing[m])}</span>;}))}
          </div>)}
          {report&&!visible.length&&<p className="ss-empty">No stock balances for this period.</p>}
          {!report&&!error&&<p className="ss-empty">Loading stock summary…</p>}
        </div>}
      {!voucherPeriod&&<div className="ss-total" style={gridStyle}><b>G r a n d &nbsp; T o t a l</b>
        {shown.flatMap(k=>metrics.map(m=><b className="ss-num" key={k+m}>{!total?'':m==='quantity'?
          groupOnly?'':qty(total[k].quantity,total.unit):m==='rate'?'':fmt(k==='outward'&&config.profit&&!frequency?total.grossOutward:total[k][m])}</b>))}
        {config.profit&&!frequency&&total&&profitCells(total).map((v,i)=><b className="ss-num" key={'profit'+i}>{fmt(v)}</b>)}
        {activeColumns.flatMap((_,i)=>metrics.map(m=><b className="ss-num" key={'col'+i+m}>{!columnReports[i]?'':m==='quantity'?qty(columnReports[i].total.closing.quantity,columnReports[i].total.unit):m==='rate'?'':fmt(columnReports[i].total.closing[m])}</b>))}</div>}
      {frequency&&report&&<div className="ss-chart" aria-label="Inward and outward stock value by period">
        <svg viewBox="0 0 1000 140" preserveAspectRatio="none" role="img" aria-label="Inward and outward values">
          <path d="M24 5 V115 H995" fill="none" stroke="#777" strokeWidth="1"/>
          {report.periods.map((p,i)=>{const max=Math.max(1,...report.periods.flatMap(x=>[Number(x.inward.value),Number(x.outward.value)]));
            const width=960/Math.max(1,report.periods.length),x=26+i*width;
            return <g key={p.start}><rect x={x+width*.2} y={115-105*Number(p.inward.value)/max} width={width*.28} height={105*Number(p.inward.value)/max} fill="#659b76"/>
              <rect x={x+width*.5} y={115-105*Number(p.outward.value)/max} width={width*.28} height={105*Number(p.outward.value)/max} fill="#779cba"/>
              {report.periods.length<=24&&<text x={x+width/2} y="132" textAnchor="middle" fontSize="9">{periodName(p,frequency)}</text>}</g>;})}
        </svg><small><i/> Inwards <i/> Outwards · {report.currency}</small></div>}
      <footer className="ss-footer">{sideButton('Q','Quit',back)}{sideButton('Enter','Expand',()=>selectedRow&&void drill(selectedRow),!selectedRow||!!voucherPeriod)}
        {sideButton('R','Remove Line',()=>{if(selectedRow){setHidden(h=>new Set([...h,keyOf(selectedRow)]));setSelected(0);}},!selectedRow)}
        {sideButton('U','Restore Line',()=>setHidden(new Set()),!hidden.size)}</footer>
    </main><aside className="ss-side">
      {sideButton('F2','Period',openPeriod)}{sideButton('F3','Company',onCompany)}{sideButton('F4',detail?'Stock Item':'Stock Group',openGroup)}
      <div className="ss-gap"/>{sideButton('F5',view==='item'?'Stock Group-wise':'Stock Item-wise',()=>changeView(view==='item'?'group':'item'),!!frequency)}
      {sideButton('F6','Monthly',()=>toggleFrequency('monthly'),!!frequency)}{sideButton('F7',config.profit?'Hide Profit':'Show Profit',toggleProfit)}
      {sideButton('F8','Valuation',()=>setDialog('valuation'),!!frequency)}{sideButton('F9','Orders',()=>{},true)}{sideButton('F10','',()=>{},true)}
      <div className="ss-gap"/>{sideButton('B','Basis of Values',()=>setDialog('basis'))}{sideButton('H','Change View',()=>setDialog('views'))}
      {sideButton('J','Exception Reports',()=>setDialog('exceptions'))}{sideButton('L','Save View',()=>setDialog('saved'))}
      <div className="ss-gap"/>{sideButton('F','Apply Filter',()=>{setDraftFilter(filter);setDialog('filter');})}{sideButton('E','Filter Details',()=>{setDraftFilter(filter);setDialog('filter');},!filter)}
      <div className="ss-gap"/>{sideButton('C','New Column',()=>openColumn('new'),!!frequency||columns.length>=12)}
      {sideButton('A','Alter Column',()=>openColumn('alter'),!!frequency||!columns.length)}
      {sideButton('D','Delete Column',()=>openColumn('delete'),!!frequency||!columns.length)}
      {sideButton('N','Auto Column',()=>openColumn('auto'),!!frequency)}
      <div className="ss-side-bottom">{sideButton('F12','Configure',()=>setDialog('config'))}</div>
    </aside></div>
    {dialog&&<div className={'ss-shade'+(dialog==='group'?' ss-picker-shade':'')}><div className="ss-popup" role="dialog" aria-modal="true">
      {dialog==='period'?<form onSubmit={savePeriod}><b>Period</b><label>From<input type="date" required value={draftStart} onChange={e=>setDraftStart(e.target.value)}/></label><label>To<input type="date" required value={draftEnd} onChange={e=>setDraftEnd(e.target.value)}/></label><button>Accept</button></form>:
      dialog==='group'?<form className="ss-picker" onSubmit={e=>{e.preventDefault();acceptPick();}}><b>Select Stock {detail?'Item':'Group'}</b>
        <label>Name of {detail?'Item':'Group'}<input autoFocus value={pickSearch} onChange={e=>setPickSearch(e.target.value)}/></label>
        <strong>List of Stock {detail?'Items':'Groups'}</strong><div className="ss-pick-list">
          {(!detail?[{id:0,name:'Primary'},...matchingPicks]:matchingPicks).map(g=><button type="button" key={g.id} className={picked===String(g.id||'')?'ss-picked':''} onClick={()=>setPicked(String(g.id||''))} onDoubleClick={()=>{setPicked(String(g.id||''));}}>{g.name}</button>)}
        </div><button>Accept</button></form>:
      dialog==='views'?<><b>Change View</b>{(['group','item','category'] as View[]).map(v=><button key={v} onClick={()=>{setScope([]);changeView(v);}}>{v==='group'?'Stock Group-wise':v==='item'?'Stock Item-wise':'Stock Category-wise'}</button>)}
        {frequencies.map(f=><button key={f} onClick={()=>toggleFrequency(f)}>{cap(f)}</button>)}</>:
      dialog==='config'?<><b>Configuration</b>{(['quantity','rate','value','opening','inward','outward','profit','closing','zero','aliases','stripe'] as (keyof Config)[]).map(k=><label className="ss-config-row" key={k}><span>{({quantity:'Show Quantity',rate:'Show Rate',value:'Show Value',opening:'Show Opening Balance',inward:'Show Goods Inwards',outward:'Show Goods Outwards',closing:'Show Closing Balance',zero:'Show Stock Items with zero Quantity or Balance',profit:'Show Consumption and Gross Profits',stripe:'Enable Stripe View',aliases:'Show aliases'})[k]}</span><input type="checkbox" checked={draftConfig[k]} onChange={e=>setDraftConfig(c=>({...c,[k]:e.target.checked}))}/></label>)}<button onClick={()=>{setConfig(draftConfig);setDialog(null);}}>Accept</button></>:
      dialog==='filter'?<form onSubmit={e=>{e.preventDefault();setFilter(draftFilter);setSelected(0);setDialog(null);}}><b>Apply Filter</b><label>Particulars<input autoFocus value={draftFilter} onChange={e=>setDraftFilter(e.target.value)}/></label><button>Accept</button><button type="button" onClick={()=>{setFilter('');setDialog(null);}}>Clear</button></form>:
      dialog==='columns'?<form onSubmit={saveColumn}><b>{cap(columnMode)} Column</b>
        {(columnMode==='alter'||columnMode==='delete')&&<label>Column<select value={columnIndex} onChange={e=>{const i=Number(e.target.value);setColumnIndex(i);setColumnStart(columns[i].start);setColumnEnd(columns[i].end);}}>{columns.map((c,i)=><option key={i} value={i}>{dateLabel(c.end)}</option>)}</select></label>}
        {columnMode!=='delete'&&<><label>From<input type="date" required value={columnStart} onChange={e=>setColumnStart(e.target.value)}/></label>
          <label>To<input type="date" required value={columnEnd} onChange={e=>setColumnEnd(e.target.value)}/></label></>}
        {columnMode==='auto'&&<small>Creates up to 12 monthly closing columns.</small>}
        <button>{columnMode==='delete'?'Delete':'Accept'}</button></form>:
      dialog==='valuation'?<><b>Valuation Method</b><p>Default uses the posted value from each item’s configured valuation method.</p><button onClick={()=>{setValuation('Default');setDialog(null);}}>{valuation} ✓</button><p>Change an item’s valuation method in its stock master before posting movements.</p></>:
      dialog==='basis'?<><b>Basis of Values</b><p>Opening and closing balances use posted stock layers. Inwards and outwards use recorded inventory cost. Transfers within the company do not change the company balance.</p></>:
      dialog==='exceptions'?<><b>Exception Reports</b><button onClick={()=>{setDialog(null);onMaster('negative');}}>Negative Stock</button><button onClick={()=>{setDialog(null);onMaster('reorder');}}>Reorder Levels</button></>:
      dialog==='saved'?<><b>Save View</b><button onClick={()=>{localStorage.setItem('navapack-stock-summary-view',JSON.stringify({view,frequency,config}));setSaved(true);setDialog(null);}}>Save current view</button>
        {saved&&<small>View saved in this browser.</small>}<button onClick={()=>{try{const s=JSON.parse(localStorage.getItem('navapack-stock-summary-view')||'null');if(s){setView(s.view);setFrequency(s.frequency);setConfig({...defaults,...s.config});setScope([]);}}catch{setError('Unable to load the saved view.');}setDialog(null);}}>Load saved view</button></>:
      <><b>Stock Summary Help</b><p>F2 changes the period. F4 selects a group. F5 switches between groups and items. F6 opens the monthly view. Enter drills down. F12 configures the columns.</p></>}
      <button onClick={()=>setDialog(null)}>Esc: Close</button>
    </div></div>}
  </div>;
}
