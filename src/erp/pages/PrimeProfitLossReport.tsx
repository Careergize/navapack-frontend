import { Fragment as ReactFragment, useEffect, useMemo, useState } from 'react';
import { api } from '@erp/lib/api';
import type { DetailedProfitLossData, StockRow } from './FinanceProfitLoss';
import './prime-profit-loss.css';

type Section = DetailedProfitLossData['sections'][number];
type Ledger = Section['accounts'][number] & { reportGroup?: string };
type Entry = Ledger['entries'][number];
type Line = { label: string; value: number; action?: () => void; emphasis?: boolean; debit?:number; credit?:number };
type Drill = { title: string; accounts?: Ledger[]; groupPath?: string; ledger?: Ledger; stock?: 'opening' | 'closing'; stockGroup?:string; stockItem?:string; stockMonth?:{start:string;end:string}; stockMonthly?:boolean; stockPeriod?:{start:string;end:string}; entry?: Entry; voucherDocument?:number; returnMonthly?:boolean };
type StockPeriod = {start:string;end:string;opening:{quantity:string;value:string};inward:{quantity:string;value:string};outward:{quantity:string;value:string};closing:{quantity:string;value:string}};
type StockVoucher = {id:number;document:number|null;date:string;number:string;kind:string;particulars:string;inward:{quantity:string;value:string};outward:{quantity:string;value:string};closing:{quantity:string;value:string}};
type StockMovement = {id:number;groupId:number|null;unit:string;opening:{quantity:string;value:string};inward:{quantity:string;value:string};outward:{quantity:string;value:string};closing:{quantity:string;value:string}};
type VoucherDetail = {number:string;date:string;kind:string;currency:string;partyName:string;notes:string;total:string;
  journal:{id:number;accountName:string;debit:string;credit:string}[]};
type Config = { percentages: boolean; excludeZero: boolean; detailed: boolean; vertical: boolean; gross: boolean; aliases: boolean; base: boolean; stripe: boolean };
const initialConfig: Config = { percentages:false, excludeZero:false, detailed:false, vertical:false, gross:true, aliases:false, base:false, stripe:false };
const money = (n: number | string) => Number(n).toLocaleString('en-IN', { minimumFractionDigits:2, maximumFractionDigits:2 });
const formatDisplayDate = (s:string) => {
  const date=new Date(s+'T12:00:00Z');
  return Number.isNaN(date.getTime())?s:date.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'}).replaceAll(' ','-');
};
const quantity = (n:number|string) => Number(n).toLocaleString('en-IN',{maximumFractionDigits:6});
const amount = (rows: Ledger[]) => rows.reduce((sum, row) => sum + Number(row.amount), 0);
const signedBalance = (rows: Ledger[]) => rows.reduce((n,a)=>n+a.entries.reduce((s,e)=>s+Number(e.debit)-Number(e.credit),0),0);
const debitCredit = (rows: Ledger[]) => {
  const balance=signedBalance(rows);
  return {debit:Math.max(balance,0),credit:Math.max(-balance,0)};
};
const groupLabel = (row: Ledger, fallback: string) => row.reportGroup || row.group.split(' / ')[0] || fallback;
const monthRanges = (start: string, end: string) => {
  const result: {start:string;end:string}[] = [];
  let cursor = new Date(start + 'T00:00:00Z');
  const last = new Date(end + 'T00:00:00Z');
  while (cursor <= last && result.length < 36) {
    const monthEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth()+1, 0));
    result.push({start:cursor.toISOString().slice(0,10),end:(monthEnd < last ? monthEnd : last).toISOString().slice(0,10)});
    cursor = new Date(monthEnd.getTime()+86400000);
  }
  return result;
};

export function PrimeProfitLossReport({ data, onPeriod, onCompany, companies, onSwitchCompany, onExit, onExport, onRefresh, onDetailed }: {
  data: DetailedProfitLossData; onPeriod?: (start:string,end:string)=>void; onCompany?:()=>void;
  companies?:{id:number;company:string}[]; onSwitchCompany?:(id:number)=>void;
  onExit?:()=>void; onExport:()=>void; onRefresh:()=>void; onDetailed:()=>void;
}) {
  const [config,setConfig] = useState(initialConfig), [draft,setDraft] = useState(initialConfig);
  const [dialog,setDialog] = useState<string|null>(null);
  const [stack,setStack] = useState<Drill[]>([]);
  const [drillLedgerWise,setDrillLedgerWise]=useState(false), [drillMonthly,setDrillMonthly]=useState(false);
  const [side,setSide] = useState<0|1>(0), [index,setIndex] = useState(0);
  const [from,setFrom] = useState(data.start), [to,setTo] = useState(data.end);
  const [filter,setFilter] = useState(''), [filterDraft,setFilterDraft] = useState('');
  const [hidden,setHidden] = useState<string[]>([]);
  const [monthly,setMonthly] = useState<DetailedProfitLossData[]|null>(null);
  const [comparisons,setComparisons] = useState<{start:string;end:string;data:DetailedProfitLossData}[]>([]);
  const [columnMode,setColumnMode] = useState<'new'|'alter'|'delete'|'auto'>('new');
  const [columnIndex,setColumnIndex] = useState(0), [columnFrom,setColumnFrom] = useState(data.start), [columnTo,setColumnTo] = useState(data.end);
  const [message,setMessage] = useState('');
  const [companySearch,setCompanySearch]=useState('');
  const [voucher,setVoucher] = useState<VoucherDetail|null>(null), [voucherError,setVoucherError] = useState('');
  const [stockPeriods,setStockPeriods]=useState<StockPeriod[]>([]), [stockVouchers,setStockVouchers]=useState<StockVoucher[]>([]);
  const [stockError,setStockError]=useState('');
  const [stockOpening,setStockOpening]=useState<{quantity:string;value:string}|null>(null);
  const [stockItemWise,setStockItemWise]=useState(false);
  const [stockMovements,setStockMovements]=useState<StockMovement[]>([]);
  const drill = stack.at(-1);
  const section = (key:string) => data.sections.find(s=>s.key===key);
  const push = (value:Drill) => {setStack(s=>[...s,{...value,returnMonthly:drillMonthly}]);setIndex(0);setSide(0);setDialog(null);setDrillMonthly(false);setDrillLedgerWise(false);};
  const back = () => {
    if(dialog){setDialog(null);setMessage('');return;}
    if(drillMonthly){setDrillMonthly(false);setIndex(0);return;}
    if(stack.length){setStack(s=>s.slice(0,-1));setDrillMonthly(!!drill?.returnMonthly);setDrillLedgerWise(false);setIndex(0);setSide(0);return;}
    onExit?.();
  };
  const groupLines = (key:string): Line[] => {
    const s=section(key); if(!s)return [];
    const groups=new Map<string,Ledger[]>();
    for(const a of s.accounts){
      const label=groupLabel(a,a.group); groups.set(label,[...(groups.get(label)??[]),a]);
    }
    return [...groups].flatMap(([label,accounts])=>{
      const value=amount(accounts);
      if(config.excludeZero && value===0)return [];
      if(config.detailed)return accounts.filter(a=>!config.excludeZero||Number(a.amount)!==0).map(a=>({
        label:config.aliases&&a.alias?a.name+' ('+a.alias+')':a.name, value:Number(a.amount), action:()=>push({title:'Ledger Vouchers',ledger:a}),
      }));
      const parts=accounts[0].group.split(' / '),position=parts.indexOf(label);
      return [{label,value,action:()=>push({title:'Group Summary',accounts,
        groupPath:position<0?undefined:parts.slice(0,position+1).join(' / ')})}];
    });
  };
  const opening=Number(data.stock?.openingValue??0),closing=Number(data.stock?.closingValue??0);
  const gross=Number(data.totals.grossProfit)+closing-opening, net=Number(data.totals.netProfit);
  const stockLine=(kind:'opening'|'closing'):Line=>({
    label:kind==='opening'?'Opening Stock':'Closing Stock',value:kind==='opening'?opening:closing,
    action:()=>push({title:kind==='opening'?'Opening Stock Summary':'Closing Stock Summary',stock:kind}),
  });
  const adjustment=closing-opening;
  const left:Line[]=[...(opening?[stockLine('opening')]:[]),...groupLines('direct_expense'),...groupLines('cost_of_sales')];
  const right:Line[]=[...groupLines('sales'),...(closing?[stockLine('closing')]:[])];
  const tradingTotal=right.reduce((n,r)=>n+r.value,0)+Math.max(-gross,0);
  if(gross>=0)left.push({label:'Gross Profit c/o',value:gross,emphasis:true});
  else right.push({label:'Gross Loss c/o',value:-gross,emphasis:true});
  left.push({label:'Total',value:tradingTotal,emphasis:true});
  right.push({label:'Total',value:tradingTotal,emphasis:true});
  const tradingLeft=left.slice(0,-1), tradingRight=right.slice(0,-1);
  left.pop(); right.pop();
  const leftTradingLength=left.length, rightTradingLength=right.length;
  if(gross<0)left.push({label:'Gross Loss b/f',value:-gross,emphasis:true});
  else right.push({label:'Gross Profit b/f',value:gross,emphasis:true});
  left.push(...groupLines('indirect_expense'),...groupLines('unclassified_expense'));
  right.push(...groupLines('other_income'),...groupLines('unclassified_income'));
  // Posted COGS already includes stock issues. Reconcile the trading display to posted net profit.
  if(adjustment>0)left.push({label:'Inventory valuation adjustment',value:adjustment,action:()=>setDialog('basis')});
  if(adjustment<0)right.push({label:'Inventory valuation adjustment',value:-adjustment,action:()=>setDialog('basis')});
  if(net>=0)left.push({label:'Nett Profit',value:net,emphasis:true});
  else right.push({label:'Nett Loss',value:-net,emphasis:true});
  const operatingTotal=right.slice(right.findIndex(r=>r.label==='Gross Profit b/f')).reduce((n,r)=>n+r.value,0);
  const safeOperatingTotal=Number.isFinite(operatingTotal)&&gross>=0?operatingTotal:
    left.slice(left.findIndex(r=>r.label==='Gross Loss b/f')).reduce((n,r)=>n+r.value,0);
  left.push({label:'Total',value:safeOperatingTotal,emphasis:true});
  right.push({label:'Total',value:safeOperatingTotal,emphasis:true});
  const filterLines=(rows:Line[])=>rows.filter(r=>!hidden.includes(r.label)&&(!filter||!r.action||r.label.toLowerCase().includes(filter.toLowerCase())));
  const trading=[filterLines(tradingLeft),filterLines(tradingRight)];
  const operating=[filterLines(left.slice(leftTradingLength)),filterLines(right.slice(rightTradingLength))];
  const sides=[...trading.map((r,i)=>[...r,...operating[i]])];
  const verticalRows:Line[]=[...groupLines('sales'),...(closing?[stockLine('closing')]:[]),
    ...groupLines('other_income'),...groupLines('unclassified_income'),
    ...(opening?[stockLine('opening')]:[]),...groupLines('direct_expense'),...groupLines('cost_of_sales'),
    ...groupLines('indirect_expense'),...groupLines('unclassified_expense'),
    ...(adjustment>0?[{label:'Inventory valuation adjustment',value:adjustment,action:()=>setDialog('Basis of Values')}]:[]),
    ...(adjustment<0?[{label:'Inventory valuation adjustment',value:-adjustment,action:()=>setDialog('Basis of Values')}]:[]),
    {label:net>=0?'Nett Profit':'Nett Loss',value:Math.abs(net),emphasis:true}];
  const groupDrillRows:Line[]=drill?.accounts?(()=>{
    const children=new Map<string,Ledger[]>(), direct:Ledger[]=[];
    for(const a of drill.accounts){
      if(drillLedgerWise){direct.push(a);continue;}
      const prefix=drill.groupPath?drill.groupPath+' / ':'';
      const rest=prefix&&a.group.startsWith(prefix)?a.group.slice(prefix.length):'';
      if(rest){const child=rest.split(' / ')[0];children.set(child,[...(children.get(child)??[]),a]);}
      else direct.push(a);
    }
    return [...[...children].map(([name,accounts])=>({label:name,value:amount(accounts),...debitCredit(accounts),
      action:()=>push({title:'Group Summary',accounts,groupPath:drill.groupPath+' / '+name})})),
      ...direct.map(a=>({label:a.name,value:Number(a.amount),...debitCredit([a]),action:()=>push({title:'Ledger Vouchers',ledger:a})}))];
  })():[];
  const stockRows=data.stock?.rows??[];
  const stockValue=(r:StockRow)=>Number(drill?.stock==='opening'?r.openingValue:r.closingValue);
  const stockQty=(r:StockRow)=>Number(drill?.stock==='opening'?r.openingQuantity:r.closingQuantity);
  const stockGroups=[...new Set(stockRows.map(r=>r.groupName||'Ungrouped'))].sort();
  const displayedStock=stockRows.filter(r=>drill?.stockGroup===undefined||(r.groupName||'Ungrouped')===drill.stockGroup);
  const stockTotals=displayedStock.reduce((n,r)=>({opening:n.opening+Number(r.openingValue),closing:n.closing+Number(r.closingValue),
    openingQty:n.openingQty+Number(r.openingQuantity),closingQty:n.closingQty+Number(r.closingQuantity)}),{opening:0,closing:0,openingQty:0,closingQty:0});
  const stockUnits=[...new Set(displayedStock.map(r=>r.unit))];
  const movementLabels=drill?.stockGroup!==undefined||stockItemWise?
    stockRows.filter(r=>stockMovements.some(m=>m.id===r.productId)).map(r=>r.name):
    [...new Set(stockRows.filter(r=>stockMovements.some(m=>m.id===r.productId)).map(r=>r.groupName||'Ungrouped'))].sort();
  const movementRows=movementLabels.map(label=>{
    const items=stockMovements.filter(m=>stockRows.some(r=>r.productId===m.id&&
      ((drill?.stockGroup!==undefined||stockItemWise)?r.name===label:(r.groupName||'Ungrouped')===label)));
    const sum=(key:'inward'|'outward'|'closing')=>({quantity:new Set(items.map(m=>m.unit)).size===1?items.reduce((n,m)=>n+Number(m[key].quantity),0):0,
      value:items.reduce((n,m)=>n+Number(m[key].value),0),unit:items[0]?.unit??''});
    return {label,inward:sum('inward'),outward:sum('outward'),closing:sum('closing')};
  });
  const stockDrillRows:Line[]=drill?.stockMonthly?stockPeriods.map(p=>({label:new Date(p.start+'T12:00:00Z').toLocaleDateString('en-GB',{month:'long',timeZone:'UTC'}),value:Number(p.closing.value),
    action:()=>push({...drill,title:'Stock Group Summary',stockMonthly:false,stockPeriod:{start:p.start,end:p.end}})})):
    drill?.stockPeriod&&!drill.stockItem?movementRows.map(r=>({label:r.label,value:r.closing.value,
      action:()=>{const item=stockRows.find(s=>s.name===r.label);if(item?.productId)push({title:'Stock Item Vouchers',stock:drill.stock,stockItem:String(item.productId),stockMonth:drill.stockPeriod});
        else push({...drill,stockGroup:r.label});}})):
    drill?.stockItem?(drill.stockMonth?stockVouchers.map(v=>({label:v.number,value:Number(v.closing.value),
    action:v.document?()=>push({title:'Stock Voucher '+v.number,voucherDocument:v.document!}):undefined})):stockPeriods.map(p=>({label:formatDisplayDate(p.start),value:Number(p.closing.value),
    action:()=>push({...drill,title:'Stock Item Vouchers',stockMonth:{start:p.start,end:p.end}})}))):
    drill?.stockGroup!==undefined?stockRows.filter(r=>(r.groupName||'Ungrouped')===drill.stockGroup).sort((a,b)=>a.name.localeCompare(b.name)).map(r=>({label:r.name,value:stockValue(r),
      action:r.productId?()=>push({...drill,title:'Stock Item Monthly Summary',stockItem:String(r.productId)}):undefined})):
    stockItemWise?stockRows.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(r=>({label:r.name,value:stockValue(r),
      action:r.productId?()=>push({...drill!,title:'Stock Item Monthly Summary',stockItem:String(r.productId)}):undefined})):
    stockGroups.map(g=>({label:g,value:stockRows.filter(r=>(r.groupName||'Ungrouped')===g).reduce((n,r)=>n+stockValue(r),0),
      action:()=>push({...drill!,title:'Stock Group Summary',stockGroup:g})}));
  const drillRows:Line[]=drill?.stock?stockDrillRows:drill?.accounts?groupDrillRows:
    drill?.ledger?drill.ledger.entries.map(e=>({label:formatDisplayDate(e.date)+'  '+e.voucherType+'  '+e.number,value:Number(e.amount),action:()=>push({title:'Voucher '+e.number,entry:e})})):
    [];
  const inRange=(a:Ledger,r:{start:string;end:string}):Ledger=>{
    const entries=a.entries.filter(e=>e.date>=r.start&&e.date<=r.end);
    const signed=entries.reduce((n,e)=>n+Number(e.debit)-Number(e.credit),0);
    const income=['sales','other_income','unclassified_income'].includes(a.section??'');
    return {...a,entries,amount:String(income?-signed:signed)};
  };
  const drillMonths:Line[]=drill&&(drill.accounts||drill.ledger)?monthRanges(data.start,data.end).map(r=>{
    const accounts=(drill.accounts??(drill.ledger?[drill.ledger]:[])).map(a=>inRange(a,r));
    const entries=accounts.flatMap(a=>a.entries);
    return {label:formatDisplayDate(r.start)+' to '+formatDisplayDate(r.end),value:amount(accounts),
      debit:entries.reduce((n,e)=>n+Number(e.debit),0),credit:entries.reduce((n,e)=>n+Number(e.credit),0),
      action:()=>push(drill.ledger?{title:'Ledger Vouchers',ledger:accounts[0]}:{title:'Group Summary',accounts,groupPath:drill.groupPath})};
  }):[];
  const activeRows=drillMonthly?drillMonths:drill?drillRows:config.vertical?verticalRows:config.gross?sides[side]:sides[side].filter(r=>!r.label.startsWith('Gross'));
  const allLedgers=data.sections.flatMap(s=>s.accounts);
  const groupChoices=[...new Set(allLedgers.map(a=>groupLabel(a,a.group)))].sort();
  const selectDrill=(name:string,ledger=false)=>{
    const accounts=allLedgers.filter(a=>groupLabel(a,a.group)===name);
    const a=allLedgers.find(row=>row.code===name);
    const parts=accounts[0]?.group.split(' / ')??[],pos=parts.indexOf(name);
    const next:Drill=ledger&&a?{title:'Ledger Vouchers',ledger:a}:{title:'Group Summary',accounts,
      groupPath:pos<0?undefined:parts.slice(0,pos+1).join(' / ')};
    setStack(s=>[...s.slice(0,-1),next]);setDrillMonthly(false);setDrillLedgerWise(false);setDialog(null);setIndex(0);
  };
  useEffect(()=>{
    let active=true;setVoucher(null);setVoucherError('');
    const document=drill?.entry?.document??drill?.voucherDocument;
    if(document)void api.get<VoucherDetail>('/accounting/vouchers/'+document+'/')
      .then(r=>{if(active)setVoucher(r.data);}).catch(()=>{if(active)setVoucherError('Unable to load voucher details.');});
    return()=>{active=false;};
  },[drill]);
  useEffect(()=>{
    let active=true;setStockPeriods([]);setStockVouchers([]);setStockOpening(null);setStockMovements([]);setStockError('');
    if(!drill?.stockItem&&!drill?.stockMonthly&&!drill?.stockPeriod)return;
    const load=async()=>{
      try {
        if(drill.stockMonthly||drill.stockPeriod){
          const groupId=data.stock?.rows.find(r=>(r.groupName||'Ungrouped')===drill.stockGroup)?.groupId;
          const groupFilter=drill.stockGroup!==undefined?{group:groupId??'ungrouped',direct:1}:{};
          const params=drill.stockPeriod?{...drill.stockPeriod}:{start:data.start,end:data.end,interval:'monthly'};
          let r=await api.get<{periods:StockPeriod[];products:StockMovement[];fiscalMonth:number}>('/accounting/stock-summary/',{params:{...params,...groupFilter}});
          if(drill.stockMonthly){
            const month=r.data.fiscalMonth||4,d=new Date(data.start+'T00:00:00Z'),year=d.getUTCFullYear()-(d.getUTCMonth()+1<month?1:0);
            const start=new Date(Date.UTC(year,month-1,1)).toISOString().slice(0,10),end=new Date(Date.UTC(year+1,month-1,0)).toISOString().slice(0,10);
            r=await api.get('/accounting/stock-summary/',{params:{start,end,interval:'monthly',...groupFilter}});
          }
          if(active){setStockPeriods(r.data.periods);setStockMovements(r.data.products);}
        } else if(drill.stockMonth){
          const r=await api.get<{vouchers:StockVoucher[];products:{opening:{quantity:string;value:string}}[]}>('/accounting/stock-summary/',{params:{...drill.stockMonth,item:drill.stockItem,vouchers:1}});
          if(active){setStockVouchers(r.data.vouchers);setStockOpening(r.data.products[0]?.opening??null);}
        } else {
          const base=await api.get<{fiscalMonth:number}>('/accounting/stock-summary/',{params:{start:data.start,end:data.end,item:drill.stockItem}});
          const month=base.data.fiscalMonth||4, d=new Date(data.start+'T00:00:00Z');
          const year=d.getUTCFullYear()-(d.getUTCMonth()+1<month?1:0);
          const start=new Date(Date.UTC(year,month-1,1)), end=new Date(Date.UTC(year+1,month-1,0));
          const r=await api.get<{periods:StockPeriod[]}>('/accounting/stock-summary/',{params:{start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10),item:drill.stockItem,interval:'monthly'}});
          if(active)setStockPeriods(r.data.periods);
        }
      }catch{if(active)setStockError('Unable to load stock details.');}
    };void load();return()=>{active=false;};
  },[drill,data.start,data.end,data.stock?.rows]);
  const openConfig=()=>{setDraft(config);setDialog('Configuration');};
  const openPeriod=()=>{setFrom(data.start);setTo(data.end);setDialog('Period');};
  const openColumn=(mode:'new'|'alter'|'delete'|'auto')=>{
    setColumnMode(mode);setColumnIndex(0);setColumnFrom(comparisons[0]?.start??data.start);
    setColumnTo(comparisons[0]?.end??data.end);setMessage('');setDialog('Column');
  };
  const loadColumns=async()=>{
    if(columnMode==='delete'){setComparisons(c=>c.filter((_,i)=>i!==columnIndex));setDialog(null);return;}
    if(!columnFrom||!columnTo||columnFrom>columnTo){setMessage('Select a valid date range.');return;}
    const ranges=columnMode==='auto'?monthRanges(columnFrom,columnTo).slice(0,12):[{start:columnFrom,end:columnTo}];
    try {
      const loaded=await Promise.all(ranges.map(async r=>({...r,data:(await api.get<DetailedProfitLossData>('/accounting/detailed-profit-loss/',{params:r})).data})));
      setComparisons(c=>columnMode==='alter'?c.map((v,i)=>i===columnIndex?loaded[0]:v):columnMode==='auto'?loaded:[...c,...loaded]);
      setDialog(null);
    } catch {setMessage('Unable to load the comparison period.');}
  };
  const showMonthly=()=>{
    if(monthly){setMonthly(null);return;}
    setDialog('Loading monthly');
    void Promise.all(monthRanges(data.start,data.end).map(async r=>(await api.get<DetailedProfitLossData>('/accounting/detailed-profit-loss/',{params:r})).data))
      .then(rows=>{setMonthly(rows);setDialog(null);})
      .catch(()=>{setMessage('Unable to load monthly figures.');setDialog('Message');});
  };
  const activate=(i:number,s:0|1=side)=>{setSide(s);setIndex(i);};
  const expand=()=>{activeRows[index]?.action?.();};
  const handleAction=(key:string)=>{
    switch(key){
      case 'F2':openPeriod();return true;
      case 'F3':case 'k':setCompanySearch('');setDialog('Company');return true;
      case 'F4':if(drill?.stock)setDialog(drill.stockItem?'Select Stock Item':'Select Stock Group');
        else if(drill?.accounts||drill?.ledger)setDialog(drill.ledger?'Select Ledger':'Select Group');return true;
      case 'F5':if(drill?.stock&&!drill.stockItem&&!drill.stockMonthly&&drill.stockGroup===undefined){setStockItemWise(v=>!v);setIndex(0);}
        else if(drill?.accounts){setDrillLedgerWise(v=>!v);setDrillMonthly(false);setIndex(0);}return true;
      case 'F6':if(drill?.stock&&!drill.stockItem&&!drill.stockPeriod){setStack(s=>s.map((d,i)=>i===s.length-1?{...d,stockMonthly:!d.stockMonthly,
        title:d.stockMonthly&&d.stockGroup===undefined?(d.stock==='opening'?'Opening Stock Summary':'Closing Stock Summary'):'Stock Group Summary'}:d));setIndex(0);}
        else if(drill?.accounts||drill?.ledger){setDrillMonthly(v=>!v);setIndex(0);}return true;
      case 'F8':setDialog('Valuation');return true;
      case 'F12':openConfig();return true;
      case 'F1':setDialog('Help');return true;
      case 'b':setDialog('Basis of Values');return true;
      case 'h':setDialog('Change View');return true;
      case 'j':setDialog('Exception Reports');return true;
      case 'l':setDialog('Save View');return true;
      case 'f':setFilterDraft(filter);setDialog('Apply Filter');return true;
      case 'c':if(comparisons.length<12)openColumn('new');return true;
      case 'a':if(comparisons.length)openColumn('alter');return true;
      case 'd':if(comparisons.length)openColumn('delete');return true;
      case 'n':openColumn('auto');return true;
      case 'e':onExport();return true;
      case 'p':window.print();return true;
      case 'r':setHidden(h=>[...h,activeRows[index]?.label].filter(Boolean));setIndex(0);return true;
      case 'u':setHidden([]);return true;
      case 'q':back();return true;
      default:return false;
    }
  };
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back();return;}
      if(dialog||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
      const key=e.key.length===1?e.key.toLowerCase():e.key;
      if(key==='ArrowDown'||key==='ArrowUp'){
        e.preventDefault();setIndex(i=>Math.max(0,Math.min(activeRows.length-1,i+(key==='ArrowDown'?1:-1))));return;
      }
      if(!drill&&!config.vertical&&(key==='ArrowLeft'||key==='ArrowRight')){e.preventDefault();activate(0,key==='ArrowLeft'?0:1);return;}
      if(key==='Enter'){e.preventDefault();expand();return;}
      if(handleAction(key)){e.preventDefault();e.stopImmediatePropagation();}
    };
    window.addEventListener('keydown',handler,true);return()=>window.removeEventListener('keydown',handler,true);
  });
  const configLabels: [keyof Config,string][]=[['percentages','Show Percentages'],['excludeZero','Exclude Accounts with zero Closing Balance'],
    ['detailed','Format of Report · Detailed'],['vertical','Show Vertical Profit & Loss A/c'],['gross','Show Gross Profit'],
    ['aliases','Display ledger names with group'],['base','Show Base Currency'],['stripe','Enable Stripe View']];
  const sideAction=(key:string,label:string,disabled=false)=><button type="button" className="ppr-shortcut" key={key} disabled={disabled} onClick={()=>handleAction(key)}>
    <kbd>{key.toUpperCase()}</kbd><span>{label}</span>
  </button>;
  const comparisonValue=(label:string,other:DetailedProfitLossData,phase?:'trading'|'operating')=>{
    const get=(key:string)=>other.sections.find(s=>s.key===key);
    const op=Number(other.stock?.openingValue??0),cl=Number(other.stock?.closingValue??0);
    const gp=Number(other.totals.grossProfit)+cl-op, np=Number(other.totals.netProfit);
    if(label==='Opening Stock')return op;if(label==='Closing Stock')return cl;
    if(label.startsWith('Gross Profit'))return Math.max(gp,0);
    if(label.startsWith('Gross Loss'))return Math.max(-gp,0);
    if(label==='Nett Profit')return Math.max(np,0);if(label==='Nett Loss')return Math.max(-np,0);
    if(label==='Inventory valuation adjustment')return Math.abs(cl-op);
    if(label==='Total'){
      if(phase==='trading')return Number(get('sales')?.total??0)+cl+Math.max(-gp,0);
      return Math.max(gp,0)+Number(get('other_income')?.total??0)+Number(get('unclassified_income')?.total??0)+Math.max(op-cl,0)+Math.max(-np,0);
    }
    let value=0;
    for(const s of other.sections)for(const a of s.accounts){
      if(groupLabel(a,a.group)===label||a.name===label||a.name+' ('+a.alias+')'===label)value+=Number(a.amount);
    }
    return value;
  };
  const renderLine=(line:Line,i:number,s:0|1,phase?:'trading'|'operating')=><div key={line.label+'-'+i}
    className={'ppr-line'+(line.emphasis?' ppr-emphasis':'')+(side===s&&index===i?' ppr-selected':'')+(line.label==='Total'?' ppr-total':'')+(line.action?' ppr-link':'')}
    onClick={()=>{activate(i,s);line.action?.();}} role="button" tabIndex={-1}>
    <span>{line.label}</span><b>{config.base?data.currency+' ':''}{money(line.value)}</b>
    {!drill&&comparisons.map(c=><b className="ppr-compare-value" key={c.start+c.end}>{money(comparisonValue(line.label,c.data,phase))}</b>)}
    {config.percentages&&<small>{Number(section('sales')?.total)?money(line.value*100/Number(section('sales')?.total))+'%':'—'}</small>}
  </div>;
  const heading=<div className="ppr-heading"><b>P a r t i c u l a r s</b><div><strong>{data.company}</strong><span>{data.start===data.end?'For '+formatDisplayDate(data.end):'For '+formatDisplayDate(data.start)+' to '+formatDisplayDate(data.end)}</span></div>
    {!drill&&comparisons.map(c=><div className="ppr-compare-heading" key={c.start+c.end}><strong>{formatDisplayDate(c.end)}</strong></div>)}</div>;
  const saveConfig=()=>{setConfig(draft);setDialog(null);setIndex(0);};
  const loadSaved=()=>{try{const saved=JSON.parse(localStorage.getItem('navapack-pnl-view')??'null');if(saved){setConfig({...initialConfig,...saved.config});setFilter(saved.filter??'');}setDialog(null);}catch{setMessage('Unable to load the saved view.');}};
  const monthIndex=useMemo(()=>monthly?.map(m=>({label:formatDisplayDate(m.start),value:Number(m.totals.netProfit),action:()=>{setMonthly(null);onPeriod?.(m.start,m.end);}}))??[],[monthly,onPeriod]);
  return <div className="ppr-screen" role="region" aria-label="Profit and Loss Account">
    <header className="ppr-top"><div className="ppr-brand">NavaPack<small>Accounting</small></div>
      <button className="ppr-search" onClick={()=>{setFilterDraft(filter);setDialog('Apply Filter');}}>Find particulars in this report</button>
      <nav><button onClick={()=>handleAction('F3')}>K: Company</button><button onClick={()=>setDialog('Change View')}>Y: Data</button>
        <button onClick={()=>setDialog('Change View')}>G: Go To</button><button onClick={onExport}>E: Export</button>
        <button onClick={()=>window.print()}>P: Print</button><button onClick={()=>setDialog('Help')}>F1: Help</button></nav>
    </header>
    <div className="ppr-body"><main className="ppr-main">
      <div className="ppr-title"><b>{drill?.title??(monthly?'Profit & Loss Monthly Summary':'Profit & Loss A/c')}</b><strong>{data.company}</strong><button onClick={back} aria-label="Close report">×</button></div>
      {!drill&&data.warnings.length>0&&<details className="ppr-warnings"><summary>Report warnings ({data.warnings.length})</summary>
        {data.warnings.map(w=><p key={w}>{w}</p>)}</details>}
      {drill?<>{(!drill.stock||drill.stockItem)&&<div className="ppr-heading"><b>{drill.stockItem?stockRows.find(r=>r.productId===Number(drill.stockItem))?.name:drill.stockGroup??drill.groupPath?.split(' /').at(-1)??drill.ledger?.name??(drill.stock?'Particulars':drill.title)}</b>
        <div><strong>{data.company}</strong><span>{drill.stockMonth?formatDisplayDate(drill.stockMonth.start)+' to '+formatDisplayDate(drill.stockMonth.end):formatDisplayDate(data.start)+' to '+formatDisplayDate(data.end)}</span></div></div>
      }
        {drill.stock?<>
          {stockError&&<p role="alert">{stockError}</p>}
          {drill.stockMonthly?<>
            <div className="ppr-stock-grid ppr-stock-movement-heading"><b>P a r t i c u l a r s</b><div><strong>Inwards</strong><strong>Outwards</strong><strong>Closing Balance</strong><span>Quantity</span><span>Value</span><span>Quantity</span><span>Value</span><span>Quantity</span><span>Value</span></div></div>
            <div className="ppr-drill">{stockPeriods[0]&&<div className="ppr-stock-grid"><i>Opening Balance</i><span/><span/><span/><span/><b>{stockUnits.length===1&&Number(stockPeriods[0].opening.quantity)?quantity(stockPeriods[0].opening.quantity)+' '+stockUnits[0]:''}</b><b>{money(stockPeriods[0].opening.value)}</b></div>}
              {stockPeriods.map((p,i)=><div key={p.start} className={'ppr-stock-grid'+(index===i?' ppr-selected':'')} onClick={()=>{activate(i,0);stockDrillRows[i]?.action?.();}}>
                <span>{stockDrillRows[i]?.label}</span><b>{Number(p.inward.quantity)&&stockUnits.length===1?quantity(p.inward.quantity)+' '+stockUnits[0]:''}</b><b>{Number(p.inward.value)?money(p.inward.value):''}</b>
                <b>{Number(p.outward.quantity)&&stockUnits.length===1?quantity(p.outward.quantity)+' '+stockUnits[0]:''}</b><b>{Number(p.outward.value)?money(p.outward.value):''}</b>
                <b>{Number(p.closing.quantity)&&stockUnits.length===1?quantity(p.closing.quantity)+' '+stockUnits[0]:''}</b><b>{money(p.closing.value)}</b></div>)}</div>
            <div className="ppr-stock-grid ppr-detail-total"><b>Grand Total</b><span/><b>{money(stockPeriods.reduce((n,p)=>n+Number(p.inward.value),0))}</b><span/><b>{money(stockPeriods.reduce((n,p)=>n+Number(p.outward.value),0))}</b><span/><b>{money(stockPeriods.at(-1)?.closing.value??0)}</b></div>
          </>:drill.stockPeriod&&!drill.stockItem?<>
            <div className="ppr-stock-grid ppr-stock-movement-heading"><b>P a r t i c u l a r s</b><div><strong>Inwards</strong><strong>Outwards</strong><strong>Closing Balance</strong><span>Quantity</span><span>Value</span><span>Quantity</span><span>Value</span><span>Quantity</span><span>Value</span></div></div>
            <div className="ppr-drill">{movementRows.map((r,i)=><div key={r.label} className={'ppr-stock-grid'+(index===i?' ppr-selected':'')} onClick={()=>{activate(i,0);stockDrillRows[i]?.action?.();}}>
              <span>{r.label}</span>{(['inward','outward','closing'] as const).map(k=><ReactFragment key={k}><b>{r[k].quantity?quantity(r[k].quantity)+' '+r[k].unit:''}</b><b>{r[k].value?money(r[k].value):''}</b></ReactFragment>)}</div>)}</div>
            <div className="ppr-stock-grid ppr-detail-total"><b>Grand Total</b>{(['inward','outward','closing'] as const).map(k=><ReactFragment key={k}><span/><b>{money(movementRows.reduce((n,r)=>n+r[k].value,0))}</b></ReactFragment>)}</div>
          </>:drill.stockItem?<>
            {drill.stockMonth?<>
              <div className="ppr-stock-voucher ppr-stock-voucher-groups"><span/><b>Inwards</b><b>Outwards</b><b>Closing Balance</b></div>
              <div className="ppr-stock-voucher ppr-detail-head"><b>Date</b><b>Particulars</b><b>Vch Type</b><b>Vch No.</b><b>Qty</b><b>Value</b><b>Qty</b><b>Value</b><b>Qty</b><b>Value</b></div>
              <div className="ppr-drill">{stockOpening&&<div className="ppr-stock-voucher"><span>{formatDisplayDate(drill.stockMonth.start)}</span><i>Opening Balance</i><span/><span/><span/><span/><span/><span/><b>{stockOpening.quantity}</b><b>{money(stockOpening.value)}</b></div>}
                {stockVouchers.map((v,i)=><div className={'ppr-stock-voucher'+(index===i?' ppr-selected':'')} key={v.id} onClick={()=>{activate(i,0);stockDrillRows[i]?.action?.();}}>
                  <span>{formatDisplayDate(v.date)}</span><span>{v.particulars}</span><span>{v.kind}</span><span>{v.number}</span>
                  <b>{Number(v.inward.quantity)?quantity(v.inward.quantity):''}</b><b>{Number(v.inward.value)?money(v.inward.value):''}</b>
                  <b>{Number(v.outward.quantity)?quantity(v.outward.quantity):''}</b><b>{Number(v.outward.value)?money(v.outward.value):''}</b><b>{quantity(v.closing.quantity)}</b><b>{money(v.closing.value)}</b>
                </div>)}
              </div>
              <div className="ppr-stock-voucher ppr-detail-total"><b/><b>Totals</b><span/><span/>
                <b>{stockVouchers.reduce((n,v)=>n+Number(v.inward.quantity),0)}</b><b>{money(stockVouchers.reduce((n,v)=>n+Number(v.inward.value),0))}</b>
                <b>{stockVouchers.reduce((n,v)=>n+Number(v.outward.quantity),0)}</b><b>{money(stockVouchers.reduce((n,v)=>n+Number(v.outward.value),0))}</b>
                <b>{stockVouchers.at(-1)?.closing.quantity??stockOpening?.quantity??''}</b><b>{money(stockVouchers.at(-1)?.closing.value??stockOpening?.value??0)}</b></div>
            </>:<><div className="ppr-stock-grid ppr-detail-head"><b>Particulars</b><b>Inwards Qty</b><b>Value</b><b>Outwards Qty</b><b>Value</b><b>Closing Qty</b><b>Value</b></div>
            <div className="ppr-drill">{stockPeriods[0]&&<div className="ppr-stock-grid"><i>Opening Balance</i><span/><span/><span/><span/><b>{quantity(stockPeriods[0].opening.quantity)}</b><b>{money(stockPeriods[0].opening.value)}</b></div>}{stockPeriods.map((p,i)=><div key={p.start} className={'ppr-stock-grid'+(index===i?' ppr-selected':'')}
              onClick={()=>{activate(i,0);stockDrillRows[i]?.action?.();}}><span>{new Date(p.start+'T00:00:00Z').toLocaleDateString('en',{month:'long',timeZone:'UTC'})}</span>
              <b>{Number(p.inward.quantity)||''}</b><b>{Number(p.inward.value)?money(p.inward.value):''}</b><b>{Number(p.outward.quantity)||''}</b><b>{Number(p.outward.value)?money(p.outward.value):''}</b>
              <b>{quantity(p.closing.quantity)}</b><b>{money(p.closing.value)}</b></div>)}</div></>}
          </>:<>
            <div className="ppr-stock-company">{drill.stockGroup&&<i>{drill.stockGroup}</i>}<strong>{data.company}</strong><span>{drill.stockPeriod?formatDisplayDate(drill.stockPeriod.start)+' to '+formatDisplayDate(drill.stockPeriod.end):data.start===data.end?'For '+formatDisplayDate(data.end):formatDisplayDate(data.start)+' to '+formatDisplayDate(data.end)}</span></div>
            {drill.stockGroup===undefined?<>
              <div className="ppr-stock-single-heading"><b>P a r t i c u l a r s</b><div><strong>{drill.stock==='opening'?'Opening Balance':'Closing Balance'}</strong><span>Quantity</span><span>Rate</span><span>Value</span></div></div>
              <div className="ppr-drill">{stockDrillRows.map((r,i)=><div key={r.label} className={'ppr-stock-single'+(index===i?' ppr-selected':'')}
                onClick={()=>{activate(i,0);r.action?.();}}><span>{r.label}</span><b/><b/><b>{money(r.value)}</b></div>)}</div>
              <div className="ppr-stock-single ppr-detail-total"><b>Grand Total</b><span/><span/><b>{money(drill.stock==='opening'?stockTotals.opening:stockTotals.closing)}</b></div>
            </>:<>
            <div className="ppr-stock-group-heading"><b>P a r t i c u l a r s</b><div><strong>Opening Balance</strong><strong>Closing Balance</strong><span>Quantity</span><span>Rate</span><span>Value</span><span>Quantity</span><span>Rate</span><span>Value</span></div></div>
            <div className="ppr-drill">{stockDrillRows.map((r,i)=>{
              const members=stockRows.filter(s=>drill.stockGroup!==undefined||stockItemWise?s.name===r.label:(s.groupName||'Ungrouped')===r.label);
              const units=[...new Set(members.map(s=>s.unit))], unit=units.length===1?units[0]:'';
              const oq=members.reduce((n,s)=>n+Number(s.openingQuantity),0),cq=members.reduce((n,s)=>n+Number(s.closingQuantity),0);
              const ov=members.reduce((n,s)=>n+Number(s.openingValue),0),cv=members.reduce((n,s)=>n+Number(s.closingValue),0);
              return <div key={r.label} className={'ppr-stock-grid'+(index===i?' ppr-selected':'')} onClick={()=>{activate(i,0);r.action?.();}}>
                <span>{r.label}</span><b>{unit&&oq?quantity(oq)+' '+unit:''}</b><b>{unit&&oq?money(ov/oq):''}</b><b>{ov?money(ov):''}</b>
                <b>{unit&&cq?quantity(cq)+' '+unit:''}</b><b>{unit&&cq?money(cv/cq):''}</b><b>{cv?money(cv):''}</b></div>;
            })}</div>
            <div className="ppr-stock-grid ppr-detail-total"><b>Grand Total</b><b>{stockUnits.length===1&&stockTotals.openingQty?quantity(stockTotals.openingQty)+' '+stockUnits[0]:''}</b><span/><b>{money(stockTotals.opening)}</b><b>{stockUnits.length===1&&stockTotals.closingQty?quantity(stockTotals.closingQty)+' '+stockUnits[0]:''}</b><span/><b>{money(stockTotals.closing)}</b></div>
            </>}
          </>}
        </>:drillMonthly?<><div className="ppr-detail-head"><b>Month</b><b>Debit</b><b>Credit</b></div>
          <div className="ppr-drill">{drillMonths.map((r,i)=><div key={r.label}
            className={'ppr-detail-row'+(index===i?' ppr-selected':'')} onClick={()=>{activate(i,0);r.action?.();}}>
            <span>{r.label}</span><b>{r.debit?money(r.debit):''}</b><b>{r.credit?money(r.credit):''}</b>
          </div>)}</div><div className="ppr-detail-row ppr-detail-total"><b>Grand Total</b>
            <b>{money(drillMonths.reduce((n,r)=>n+(r.debit??0),0))}</b><b>{money(drillMonths.reduce((n,r)=>n+(r.credit??0),0))}</b></div></>:
        drill.accounts?<><div className="ppr-detail-head"><b>P a r t i c u l a r s</b><b>Debit</b><b>Credit</b></div>
          <div className="ppr-drill">{drillRows.map((r,i)=><div key={r.label+i} className={'ppr-detail-row'+(index===i?' ppr-selected':'')}
            onClick={()=>{activate(i,0);r.action?.();}}>
            <span>{r.label}</span><b>{r.debit?money(r.debit):''}</b><b>{r.credit?money(r.credit):''}</b>
          </div>)}</div><div className="ppr-detail-row ppr-detail-total"><b>Grand Total</b>
            <b>{money(drillRows.reduce((n,r)=>n+(r.debit??0),0))}</b>
            <b>{money(drillRows.reduce((n,r)=>n+(r.credit??0),0))}</b></div></>:
        drill.ledger?<><div className="ppr-voucher-row ppr-detail-head"><b>Date</b><b>Particulars</b><b>Vch Type</b><b>Vch No.</b><b>Debit</b><b>Credit</b></div>
          <div className="ppr-drill">{drill.ledger.entries.map((e,i)=><div key={e.line}
            className={'ppr-voucher-row'+(index===i?' ppr-selected':'')}
            onClick={()=>{activate(i,0);drillRows[i]?.action?.();}}><span>{formatDisplayDate(e.date)}</span><span>{e.particulars||e.customer}</span>
            <span>{e.voucherType}</span><span>{e.number}</span><b>{Number(e.debit)?money(e.debit):''}</b><b>{Number(e.credit)?money(e.credit):''}</b>
          </div>)}</div><div className="ppr-voucher-row ppr-detail-total"><b>Grand Total</b><span/><span/><span/>
            <b>{money(drill.ledger.entries.reduce((n,e)=>n+Number(e.debit),0))}</b>
            <b>{money(drill.ledger.entries.reduce((n,e)=>n+Number(e.credit),0))}</b></div></>:
        (drill.entry||drill.voucherDocument)?<div className="ppr-drill">{voucherError?<p role="alert">{voucherError}</p>:!voucher?<p>Loading voucher…</p>:<>
          <div className="ppr-voucher-info"><b>{voucher.kind} · {voucher.number}</b><span>{formatDisplayDate(voucher.date)}</span>
            <span>{voucher.partyName}</span></div>
          <div className="ppr-detail-head"><b>Ledger</b><b>Debit</b><b>Credit</b></div>
          {voucher.journal.map(j=><div key={j.id} className="ppr-detail-row"><span>{j.accountName}</span>
            <b>{Number(j.debit)?money(j.debit):''}</b><b>{Number(j.credit)?money(j.credit):''}</b></div>)}
          <p>{voucher.notes}</p></>}</div>:<div className="ppr-drill">{drillRows.map((r,i)=>renderLine(r,i,0))}</div>}
      </>:monthly?<>{heading}<div className="ppr-drill">
        {monthIndex.map((r,i)=>renderLine(r,i,0))}</div></>:
        config.vertical?<><div className="ppr-heading"><b>P a r t i c u l a r s</b><div><strong>{data.company}</strong><span>{formatDisplayDate(data.start)} to {formatDisplayDate(data.end)}</span></div></div>
          <div className="ppr-drill">{verticalRows.map((r,i)=>renderLine(r,i,0))}</div></>:
        <div className={'ppr-columns'+(config.vertical?' ppr-vertical':'')+(config.stripe?' ppr-stripe':'')}>
          {sides.map((_,s)=><section className="ppr-column" key={s}>{heading}
            <div className="ppr-lines">
              {config.gross?<><div className="ppr-trading">
                {Array.from({length:Math.max(trading[0].length,trading[1].length)},(_,i)=>{
                  const r=trading[s][i];return r&&(!r.label.startsWith('Gross')||config.gross)?renderLine(r,i,s as 0|1,'trading'):<div key={i} className="ppr-blank"/>;
                })}
              </div>
              <div className="ppr-trade-total">{renderLine({label:'Total',value:tradingTotal,emphasis:true},-1,s as 0|1,'trading')}</div>
              <div className="ppr-operating">{operating[s].map((r,i)=>renderLine(r,trading[s].length+i,s as 0|1,'operating'))}</div></>:
              sides[s].filter(r=>!r.label.startsWith('Gross')).map((r,i)=>renderLine(r,i,s as 0|1,'operating'))}
            </div>
            <div className="ppr-bottom"><b>T o t a l</b><b>{money(safeOperatingTotal)}</b></div>
          </section>)}
        </div>}
      <footer className="ppr-footer"><button onClick={back}>Q: Quit</button><button onClick={expand}>Enter: Expand</button>
        <button onClick={()=>handleAction('r')}>R: Remove Line</button><button onClick={()=>handleAction('u')}>U: Restore Line</button></footer>
    </main><aside className="ppr-side">
      {sideAction('F2','Period',!onPeriod)}{sideAction('F3','Company',!onCompany&&!onSwitchCompany)}
      {sideAction('F4',drill?.stock?(drill.stockItem?'Stock Item':'Stock Group'):drill?.accounts?'Group':drill?.ledger?'Ledger':'',!drill?.stock&&!drill?.accounts&&!drill?.ledger)}
      {sideAction('F5',drill?.stock&&!drill.stockItem&&!drill.stockMonthly&&drill.stockGroup===undefined?(stockItemWise?'Group-wise':'Stock Item-wise'):drill?.accounts?(drillLedgerWise?'Group-wise':'Ledger-wise'):'',!drill?.accounts&&!(drill?.stock&&!drill.stockItem&&!drill.stockMonthly&&drill.stockGroup===undefined))}
      {sideAction('F6',drill?.stock&&!drill.stockItem?(drill.stockMonthly?'Summary':'Monthly'):drill?.accounts||drill?.ledger?(drillMonthly?'Summary':'Monthly'):'',(!drill?.accounts&&!drill?.ledger&&!drill?.stock)||!!drill?.stockItem||!!drill?.stockPeriod)}
      {sideAction('F7','',true)}{sideAction('F8',drill?'':'Valuation',!!drill)}{sideAction('F9','',true)}{sideAction('F10','',true)}
      <i/>{sideAction('b','Basis of Values')}{sideAction('h','Change View')}{sideAction('j','Exception Reports')}{sideAction('l','Save View')}
      <i/>{sideAction('f','Apply Filter')}{sideAction('e','Export')}<i/>
      {sideAction('c','New Column',comparisons.length>=12)}{sideAction('a','Alter Column',!comparisons.length)}
      {sideAction('d','Delete Column',!comparisons.length)}{sideAction('n','Auto Column')}
      <div className="ppr-side-end">{sideAction('F12','Configure')}</div>
    </aside></div>
    {dialog&&<div className="ppr-shade"><div className="ppr-dialog" role="dialog" aria-modal="true" aria-label={dialog}
      onKeyDown={e=>{if(e.ctrlKey&&e.key.toLowerCase()==='a'&&dialog==='Configuration'){e.preventDefault();saveConfig();}}}>
      <h3>{dialog}</h3>
      {dialog==='Configuration'?<><div className="ppr-config">{configLabels.map(([key,label])=><label key={key}>{label}
        <select value={draft[key]?'Yes':'No'} onChange={e=>setDraft(d=>({...d,[key]:e.target.value==='Yes'}))}><option>Yes</option><option>No</option></select>
      </label>)}</div><button onClick={saveConfig}>Accept</button></>:
      dialog==='Company'?<><input autoFocus aria-label="Find company" placeholder="Find company" value={companySearch} onChange={e=>setCompanySearch(e.target.value)}/>
        {(companies??[]).filter(c=>c.company.toLowerCase().includes(companySearch.toLowerCase())).map(c=><button key={c.id} onClick={()=>{onSwitchCompany?.(c.id);setDialog(null);setStack([]);setComparisons([]);}}>{c.company===data.company?'♦ ':''}{c.company}</button>)}
        {!onSwitchCompany&&<button onClick={()=>{setDialog(null);onCompany?.();}}>Manage companies</button>}</>:
      dialog==='Select Group'?<div className="ppr-choice-list">{groupChoices.map(name=><button key={name} onClick={()=>selectDrill(name)}>{name}</button>)}</div>:
      dialog==='Select Stock Group'?<div className="ppr-choice-list">{stockGroups.map(g=><button key={g} onClick={()=>{setStack(s=>[...s.slice(0,-1),{...drill!,title:'Stock Group Summary',stockGroup:g}]);setDialog(null);setIndex(0);}}>{g}</button>)}</div>:
      dialog==='Select Stock Item'?<div className="ppr-choice-list">{stockRows.filter(r=>r.productId&&(drill?.stockGroup===undefined||r.groupName===drill.stockGroup)).map(r=><button key={r.item} onClick={()=>{setStack(s=>[...s.slice(0,-1),{title:'Stock Item Monthly Summary',stock:drill?.stock,stockGroup:r.groupName,stockItem:String(r.productId)}]);setDialog(null);setIndex(0);}}>{r.name}</button>)}</div>:
      dialog==='Select Ledger'?<div className="ppr-choice-list">{allLedgers.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(a=><button key={a.code} onClick={()=>selectDrill(a.code,true)}>{a.name}</button>)}</div>:
      dialog==='Period'?<form onSubmit={e=>{e.preventDefault();if(from>to){setMessage('From must be before To.');return;}onPeriod?.(from,to);setDialog(null);setStack([]);setMonthly(null);}}>
        <label>From<input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>To<input type="date" required value={to} onChange={e=>setTo(e.target.value)}/></label><button>Accept</button></form>:
      dialog==='Apply Filter'?<form onSubmit={e=>{e.preventDefault();setFilter(filterDraft);setIndex(0);setDialog(null);}}>
        <label>Particulars<input autoFocus value={filterDraft} onChange={e=>setFilterDraft(e.target.value)}/></label><button>Accept</button>
        <button type="button" onClick={()=>{setFilter('');setDialog(null);}}>Clear</button></form>:
      dialog==='Column'?<form onSubmit={e=>{e.preventDefault();void loadColumns();}}>
        {(columnMode==='alter'||columnMode==='delete')&&<label>Column<select value={columnIndex} onChange={e=>{const i=Number(e.target.value);setColumnIndex(i);setColumnFrom(comparisons[i].start);setColumnTo(comparisons[i].end);}}>
          {comparisons.map((c,i)=><option key={i} value={i}>{formatDisplayDate(c.end)}</option>)}</select></label>}
        {columnMode!=='delete'&&<><label>From<input type="date" required value={columnFrom} onChange={e=>setColumnFrom(e.target.value)}/></label>
          <label>To<input type="date" required value={columnTo} onChange={e=>setColumnTo(e.target.value)}/></label></>}
        <button>{columnMode==='delete'?'Delete':'Accept'}</button></form>:
      dialog==='Change View'?<><button onClick={()=>{setMonthly(null);setStack([]);setConfig(c=>({...c,vertical:false}));setDialog(null);}}>Horizontal Profit & Loss</button>
        <button onClick={()=>{setMonthly(null);setConfig(c=>({...c,vertical:true}));setDialog(null);}}>Vertical Profit & Loss</button>
        <button onClick={()=>{setDialog(null);showMonthly();}}>Monthly Summary</button>
        <button onClick={()=>{setConfig(c=>({...c,detailed:!c.detailed}));setDialog(null);}}>{config.detailed?'Condensed':'Ledger-wise'}</button>
        <button onClick={()=>{setDialog(null);onRefresh();}}>Refresh report</button><button onClick={onDetailed}>Detailed schedules</button></>:
      dialog==='Save View'?<><button onClick={()=>{localStorage.setItem('navapack-pnl-view',JSON.stringify({config,filter}));setDialog(null);}}>Save current view</button>
        <button onClick={loadSaved}>Load saved view</button></>:
      dialog==='Exception Reports'?<><button onClick={()=>{setFilter('Unclassified');setDialog(null);}}>Unclassified ledgers</button>
        <button onClick={()=>{setFilter('');setDialog(null);}}>Clear filter</button></>:
      dialog==='Basis of Values'||dialog==='Valuation'?<p>{data.basis} Inventory valuation follows posted stock records. Changes to valuation settings do not rewrite posted journals.</p>:
      dialog==='Help'?<p>F2 Period · F3 Company · F5 Detailed · F6 Monthly · F12 Configure. Use arrow keys to select a line and Enter to drill down. Esc returns.</p>:null}
      {message&&<p role="alert">{message}</p>}<button onClick={()=>{setDialog(null);setMessage('');}}>Esc: Close</button>
    </div></div>}
  </div>;
}
