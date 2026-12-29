import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PrimeDayBook, type DayBookVoucher } from '../src/erp/pages/PrimeDayBook';
import { PrimeGroupSummary } from '../src/erp/pages/PrimeGroupSummary';
import { PrimeProfitLossReport } from '../src/erp/pages/PrimeProfitLossReport';
import type { DetailedProfitLossData } from '../src/erp/pages/FinanceProfitLoss';
import '../src/erp/pages/finance-prime.css';
import { api } from '../src/erp/lib/api';

const profitFixture: DetailedProfitLossData = {
  company:'Navigation test',currency:'UGX',start:'2026-04-01',end:'2026-04-30',customer:null,
  sections:[{key:'sales',label:'Sales',total:'7500',groups:[],accounts:[{code:'sales',name:'Film Sales',group:'Sales Accounts',amount:'7500',entries:[]} ]}],
  totals:{income:'7500',expenses:'6100',grossProfit:'1400',netProfit:'1400',tradingTotal:'7500',operatingTotal:'1400'},
  stock:{openingValue:'940000',closingValue:'940000',receipts:'0',issues:'0',rows:[
    {item:'FILM',name:'Plain Film',unit:'kg',productId:1,groupId:1,groupName:'Finished Goods',openingQuantity:'50',openingValue:'400000',closingQuantity:'50',closingValue:'400000',receipts:'0',issues:'0'},
    {item:'PRINT',name:'Printed Film',unit:'kg',productId:2,groupId:1,groupName:'Finished Goods',openingQuantity:'60',openingValue:'540000',closingQuantity:'60',closingValue:'540000',receipts:'0',issues:'0'}]},
  purchases:null,salesBreakdown:[],warnings:[],pendingEvents:[],companyUnassigned:{income:'0',expenses:'0'},basis:'Fixture'
};

// Isolated navigation fixture. No vouchers are posted to a server.
const vouchers: DayBookVoucher[] = [
  { id: 1, number: 'PAY-1', date: '2026-04-01', kind: 'payment', total: '100', currency: 'UGX',
    journal: [{ account: '6100', accountName: 'Rent', cash: false, debit: '100', credit: '0' },
      { account: '1100', accountName: 'Cash', cash: true, debit: '0', credit: '100' }] },
  { id: 2, number: 'INV-1', date: '2026-04-01', kind: 'invoice', total: '200', currency: 'UGX',
    journal: [{ account: '1300', accountName: 'Receivables', cash: false, debit: '200', credit: '0' },
      { account: '4100', accountName: 'Sales', cash: false, debit: '0', credit: '200' }] },
];

function Fixture() {
  const [selected, setSelected] = useState<number|null>(null);
  const [opened, setOpened] = useState<DayBookVoucher>();
  const [ledger,setLedger]=useState('');
  if(new URLSearchParams(location.search).get('view')==='profit')return <PrimeProfitLossReport data={profitFixture}
    onExport={()=>{}} onRefresh={()=>{}} onDetailed={()=>{}}/>;
  if(new URLSearchParams(location.search).get('view')==='groups'){
    if(ledger)return <main><h1>Ledger {ledger}</h1><button onClick={()=>setLedger('')}>Back to Group Summary</button></main>;
    return <PrimeGroupSummary company="Navigation test" start="2026-04-01" end="2026-04-30"
      groups={[{id:1,name:'Assets',parent_id:null},{id:2,name:'Current Assets',parent_id:1},{id:3,name:'Bank Accounts',parent_id:2}]}
      summary={[]} ledgers={[{code:'bank',name:'Sample Bank',groupId:3,opening:'100',balance:'250'}]}
      onPeriod={()=>{}} onClose={()=>{}} onCompany={()=>{}} onGoTo={()=>{}} onLedger={setLedger} onExport={()=>{}}/>;
  }
  if (opened) return <main><h1>Alter {opened.number}</h1><button onClick={()=>setOpened(undefined)}>Back to Day Book</button></main>;
  return <PrimeDayBook company="Navigation test" companies={[]} accounts={[]} voucherTypes={[]}
    documents={vouchers} drafts={[]} start="2026-04-01" end="2026-04-01" loading={false} canWrite
    selectedId={selected} onSelect={setSelected} onPeriod={()=>{}} onSwitchCompany={()=>{}}
    onCompany={()=>{}} onTypes={()=>{}} onGoTo={()=>{}} onClose={()=>{}} onCreate={()=>{}}
    onDuplicate={()=>{}} onCorrect={setOpened} onResume={()=>{}} onRefresh={async()=>{}} onExport={()=>{}} />;
}
if(new URLSearchParams(location.search).get('view')==='profit'){
  const balance=(quantity:string,value:string)=>({quantity,value});
  const products=profitFixture.stock!.rows.map(r=>({id:r.productId!,groupId:r.groupId,unit:r.unit,
    opening:balance(r.openingQuantity,r.openingValue),inward:balance('0','0'),outward:balance('0','0'),closing:balance(r.closingQuantity,r.closingValue)}));
  const periods=Array.from({length:12},(_,i)=>{
    const start=new Date(Date.UTC(2026,3+i,1)).toISOString().slice(0,10);
    const end=new Date(Date.UTC(2026,4+i,0)).toISOString().slice(0,10);
    return {start,end,opening:balance('110','940000'),inward:balance('0','0'),outward:balance('0','0'),closing:balance('110','940000')};
  });
  // The fixture never connects to an accounting server.
  api.defaults.adapter=async config=>({data:{products,periods,fiscalMonth:4,vouchers:[]},status:200,statusText:'OK',headers:{},config});
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
