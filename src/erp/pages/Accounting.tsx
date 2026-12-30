import { NumberInput } from '@erp/components/ui/NumberInput';
import { PrimeAccountingMaster } from './PrimeAccountingMaster';
import { PrimeChartList } from './PrimeChartList';
import { PrimeDayBook, type DayBookVoucher } from './PrimeDayBook';
import { PrimeReceiptsPayments, type ReceiptsPaymentsData } from './PrimeReceiptsPayments';
import { PrimeStatistics } from './PrimeStatistics';
import { PrimeGroupSummary } from './PrimeGroupSummary';
import { PrimeFundsFlow } from './PrimeFundsFlow';
import { PrimeRatioAnalysis } from './PrimeRatioAnalysis';
import { PrimeScenarios } from './PrimeScenarios';
import { PrimeGoTo, type Destination } from './PrimeGoTo';
import type { DayBookDraft } from './DayBookDraft';
import { PrimeCompanyFeatures } from './PrimeCompanyFeatures';
import { PrimeDialog } from './PrimeDialog';
import { PrimeGateway } from './PrimeGateway';
import { PrimeMasterPicker } from './PrimeMasterPicker';
import { Link } from 'react-router-dom';
import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import type { ExchangeRate } from '@erp/types';
import { masterExchangeRate, usesUsdMaster } from '@erp/lib/exchangeRates';
import { DateInput, FormInput } from '../../components/DateInput';
import { AccountERPConnections } from './AccountERPConnections';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { FinanceProfitLoss } from './FinanceProfitLoss';
import { FinanceValuationItem } from './FinanceValuationItem';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@erp/lib/api';
import { useInventory } from '@erp/context/InventoryContext';
import { finishedBalance, finishedGoodLabel } from '@erp/lib/finishedGoodsData';
import { RAW_CATEGORY_LABEL } from '@erp/lib/rawMaterialData';
import { financeErrorMessage as msg } from '@erp/lib/financeApiErrors';
import { FinanceAnalysisHome } from './FinanceAnalysisHome';
import { FinanceAnalysis } from './FinanceAnalysis';
import { Card } from '@erp/components/ui/Card';
import { SearchSelect } from '@erp/components/ui/SearchSelect';
import { CustomerProfitability, UninvoicedOrders, type CustomerProfit, type OrderCommitments } from './FinanceInsights';
import { BookOpen, ChartNoAxesCombined, CircleDollarSign, Clock3, FileText, Layers, RefreshCw, Settings2, Wallet } from 'lucide-react';
import { FinanceMasters, type FinanceMasterData } from './FinanceMasters';
import { AccountingGateway, AccountingCompanies, AccountingPlanning, AccountingOutstanding, AccountingReturns, type CompanyChoice } from './FinanceComplete';
import { accountingCompany, selectAccountingCompany } from '@erp/lib/accountingCompany';
import './finance.css';
import './finance-gold.css';
import './finance-prime.css';
import { FinanceVoucherEntry } from './FinanceVoucherEntry';
import { PrimeBanking } from './PrimeBanking';
import { FinanceMIS } from './FinanceMIS';
import { FinancePurchases } from './FinancePurchases';
import { FinanceStockWorkspace } from './FinanceStockWorkspace';
import { FinanceGoldBalance } from './FinanceGoldBalance';

type Row = Record<string, unknown>;
type Account = { code: string; name: string; kind: string; cash: boolean; control: boolean; pnl_section?: string; group_id?: number | null; opening_balance?:string };
type Party = { id: number; name: string; kind: string; group_id?: number | null; opening_balance?:string; alias?:string; source?:string|null; contact?:string; gstin?:string; tax_registration?:string };
type Book = { id?:number; company: string; currency: string; taxCountry?:string; startDate: string; fiscalMonth: number; closedThrough: string; valuation: string };
type Bootstrap = FinanceMasterData & { book: Book | null; accounts: Account[]; parties: Party[]; canWrite: boolean; canConfigure: boolean; costCentres?:{id:number;name:string;category_id:number}[]; supportsManualCashSales?: boolean; supportsPaidPurchases?: boolean; purchaseMethods?: { value: string; label: string }[]; receiptModes?: { value: string; label: string }[] };
type Doc = { id: number; number: string; date: string; kind: string; party: number | null; currency: string; outstanding: string | null; reversed: boolean; items: { id: number; description: string }[] };
type ReceiptInvoice = Pick<Doc, 'id' | 'number' | 'date' | 'currency' | 'outstanding' | 'items'> & { total?: string; paid?: string; paymentType?: string };
type CashFlowEntry = {document:number;line:number|null;date:string;voucher:string;kind:string;party:string;notes:string;direction:string;amount:string};
type Report = { receiptsAndPayments?:ReceiptsPaymentsData; voucherDrafts?:DayBookDraft[]; groupSummary?: Row[]; partyGroupSummary?: Row[]; costCategorySummary?: Row[]; customerProfit?: CustomerProfit; assignableCosts?: Row[]; orderCommitments?: OrderCommitments; currency: string; cashFlowDetails?: Row[]; cashFlowSummary?: {group:string;ledger:string;inflow:string;outflow:string;entries?:CashFlowEntry[]}[]; cashFlowGroupMapping?: Row[]; profitLoss: { income: string; expenses: string; netProfit: string; accounts: Row[] }; balanceSheet: { assets: string; liabilities: string; equity: string; retainedEarnings: string; difference: string; accounts: Row[] }; trialBalance: Row[]; trialDifference: string; cashFlow: Record<string,string>; cashBank: Row[]; partyBalances: Row[]; ledger: Row[]; ledgerOpening: string; ledgerClosing: string; transactions: Row[]; documents: (Doc & Row)[]; inventory: Row[] };
type Item = { item: string; description: string; quantity: string; unit: string; price: string; tax: string; account: string };
type Allocation = { bill: string; itemLine: string; amount: string };
type Queue = { source: string; payload: Row; error: string };
type Purchase = { id:number;number:string;supplier:string;currency:string;lines:{id:number;description:string;unit:string;remaining:string;price:string}[] };
const receiptModeHelp: Record<string,string> = {
  advance: 'Record money received before an invoice. Apply it later from Advances.',
  'against-ref': 'Apply the full receipt amount to one or more outstanding invoices. A receipt can pay part of an invoice.',
  'new-ref': 'Record the receipt under a new reference for a current purchase. Post its sales invoice separately and apply the receipt from Advances.',
  'on-account': 'Credit the customer ledger without selecting a particular invoice.',
};

const voucherCategories = [
  ['receipt', 'Receipt (customer receipt)'],
  ['payment', 'Payment'],
  ['invoice', 'Sales (sales invoice)'],
  ['bill', 'Purchase (supplier bill)'],
  ['expense', 'Expense'],
  ['transfer', 'Contra (cash or bank transfer)'],
  ['journal', 'Journal entry'],
  ['opening', 'Opening balances'],
  ['reverse', 'Reverse voucher'],
  ['credit-note','Credit Note'],['debit-note','Debit Note'],['stock-journal','Stock Journal'],['physical','Physical Stock'],['delivery','Delivery Note'],['receipt-note','Receipt Note'],['sale-order','Sales Order'],['purchase-order','Purchase Order'],
];

const input = 'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium disabled:opacity-50';
const today = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const money = (v: unknown) => Number(v ?? 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const emptyItem = (): Item => ({item:'',description:'',quantity:'1',unit:'',price:'',tax:'0',account:'6100'});

function Table({ rows, columns }: { rows: Row[]; columns?: string[] }) {
  const keys=columns ?? Object.keys(rows[0] ?? {}).filter(k => !rows.some(r => typeof r[k]==='object' && r[k]!==null));
  return <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{keys.map(k=><th className="whitespace-nowrap border-b px-3 py-3" key={k}>{k.replace(/([A-Z])/g,' $1')}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{keys.map(k=><td className="border-b px-3 py-3" key={k}>{typeof r[k]==='boolean' ? r[k]?'Yes':'No' : formatDisplayDate(String(r[k] ?? '—'))}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="py-5 text-sm text-gray-500">No posted records for these filters.</p>}</div>;
}
function PartyLedgerDetails({ report, party }: { report: Report; party: string }) {
  const ledgerDocuments = new Set(report.ledger.map(row => String(row.document)));
  const documents = report.documents.filter(doc => String(doc.party) === party || ledgerDocuments.has(String(doc.id)));
  const documentIds = new Set(documents.map(doc => String(doc.id)));
  const items = report.transactions.filter(row => documentIds.has(String(row.document)));

  return <>
    {[
      { kind: 'invoice', title: 'Sales invoice details' },
      { kind: 'bill', title: 'Purchase bill details' },
      { kind: 'receipt', title: 'Customer receipts' },
      { kind: 'payment', title: 'Supplier payments' },
    ].map(({ kind, title }) => {
      const vouchers = documents.filter(doc => doc.kind === kind);
      const itemRows = items.filter(row => row.kind === kind);
      const isTrade = kind === 'invoice' || kind === 'bill';
      return <section key={kind} className="mt-5">
        <h3 className="font-semibold">{title}</h3>
        <Table rows={vouchers.map(doc => {
          const payment = kind === 'invoice' ? doc.salePayment : doc.purchasePayment;
          return {
          date: doc.date, voucher: doc.number, currency: doc.currency,
          amount: doc.total == null ? null : money(doc.total),
          ...(isTrade && {
            paymentType: payment === 'cash' ? 'Cash' : payment === 'credit' ? 'Credit' : 'Unknown',
            outstanding: doc.outstanding == null ? null : money(doc.outstanding),
          }),
          status: doc.reversed ? 'Reversed' : 'Posted', notes: doc.notes,
          };
        })} />
        {itemRows.length > 0 && <Table rows={itemRows} columns={['date','number','description','quantity','unit','price','net','tax','currency']} />}
      </section>;
    })}
  </>;
}
 
const cashFlowGroups = [
  'Current Assets', 'Sales Accounts', 'Purchase Accounts',
  'Direct Expenses', 'Indirect Income', 'Indirect Expenses',
];

function CashFlowSummary({report}: {report: Report}) {
  if (!report.cashFlowSummary) return null;
  const totals = {inflow: 0, outflow: 0};
  const columns = (['inflow', 'outflow'] as const).map(direction => {
    const groups = new Map<string, {ledger:string; amount:number; vouchers:CashFlowEntry[]}[]>();
    for (const row of report.cashFlowSummary ?? []) {
      const amount = Number(row[direction]);
      if (!amount) continue;
      const entries = groups.get(row.group) ?? [];
      entries.push({ledger:row.ledger, amount, vouchers:(row.entries ?? []).filter(entry => entry.direction === direction)});
      groups.set(row.group, entries);
      totals[direction] += amount;
    }
    return <section key={direction} className="pnl-column flex flex-col">
      <h3 className="pnl-column-title capitalize">{direction}</h3>
      <div className="flex-1">
        {[...groups].map(([group, entries]) => <details className="pnl-section" key={group}>
          <summary className="cursor-pointer font-semibold">
            <span className="ml-1">{group}</span>
            <span className="float-right tabular-nums">{money(entries.reduce((sum, row) => sum + row.amount, 0))}</span>
          </summary>
          {entries.map(row => <details className="mt-2 pl-4 text-sm" key={row.ledger}>
            <summary className="cursor-pointer">
              <span className="ml-1">{row.ledger}</span>
              <span className="float-right tabular-nums">{money(row.amount)}</span>
            </summary>
            <Table rows={row.vouchers.map(voucher => ({
              date: voucher.date, voucher: voucher.voucher, type: voucher.kind,
              party: voucher.party, notes: voucher.notes, amount: money(voucher.amount),
            }))} />
          </details>)}
        </details>)}
        {!groups.size && <p className="p-3 text-sm text-gray-500">No posted {direction}.</p>}
      </div>
      <div className="pnl-line pnl-balance"><strong>Total</strong><strong>{money(totals[direction])}</strong></div>
    </section>;
  });
  const net = totals.inflow - totals.outflow;
  return <section className="pnl-sheet mb-4" aria-label="Cash Flow Summary">
    <div className="pnl-columns">{columns}</div>
    <p className="pnl-caption text-center font-semibold">Net {net < 0 ? 'outflow' : net > 0 ? 'inflow' : 'cash flow'} · {report.currency} {money(Math.abs(net))}</p>
  </section>;
}

function CashFlowView({ report, start, end }: { report: Report; start: string; end: string }) {
  const flow = report.cashFlowDetails ?? Object.entries(report.cashFlow).map(([category, net]) => ({ category, net }));
  const groups = cashFlowGroups.flatMap(name => {
    const matching = (report.groupSummary ?? []).filter(row =>
      String(row.name).trim().toLowerCase().replace(/incomes$/, 'income') === name.toLowerCase());
    return matching.length ? matching : [{ name, status: 'Group not configured' }];
  });

  return <div className="space-y-4">
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Cash Flow Summary</h2>
          <p className="text-sm text-gray-500">{formatDisplayDate(start)} to {formatDisplayDate(end)} · {report.currency}</p>
        </div>
        <button type="button" className={button} onClick={() => exportCsv('cash-flow', flow)}>Export cash flow CSV</button>
      </div>
      <CashFlowSummary report={report}/>
      <Table rows={flow} columns={report.cashFlowDetails ? ['category','inflows','outflows','net'] : ['category','net']} />
    </Card>
    <Card>
      <h3 className="font-semibold">Account group balances</h3>
      <p className="mb-3 text-sm text-gray-500">Group balances include credit activity and use debit-positive signs. Parent balances include their subgroups.</p>
      <Table rows={groups} columns={['name','opening','debit','credit','balance','status']} />
    </Card>
    {report.cashFlowGroupMapping?.length ? <Card>
      <h3 className="font-semibold">Tally group classification</h3>
      <p className="mb-3 text-sm text-gray-500">Use these classifications when reviewing posted cash movements. Cash flow totals use the activity recorded on each voucher.</p>
      <Table rows={report.cashFlowGroupMapping} columns={['group','classification','statement','activity','nature','treatment']} />
    </Card> : null}
  </div>;
}

function exportCsv(name: string, rows: Row[]) {
  const keys=Object.keys(rows[0] ?? {}).filter(k=>!rows.some(r=>typeof r[k]==='object' && r[k]!==null));
  const cell=(v:unknown)=>'"'+String(v??'').replace(/^[=+@\-]/,"'$&").replaceAll('"','""')+'"';
  const csv=[keys.map(cell).join(','),...rows.map(r=>keys.map(k=>cell(typeof r[k] === 'string' ? formatDisplayDate(String(r[k])) : r[k])).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})); const a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function AccountingPage() {
  const sequence=useRef(0);
  const { finishedProducts, finishedMovements, finishedLoading, finishedError, reloadFinished,
    rawMaterials, rawLoading, rawError, reloadRaw } = useInventory();
  const [boot,setBoot]=useState<Bootstrap|null>(null), [report,setReport]=useState<Report|null>(null), [queue,setQueue]=useState<Queue[]>([]);
  const [showPeriod,setShowPeriod]=useState(false);
  const [masterIntent,setMasterIntent]=useState<string>();
  const [nativeMaster,setNativeMaster]=useState<string>();
  const [chartEdit,setChartEdit]=useState<string>();
  const [masterOverlay,setMasterOverlay]=useState<{section:string;view:string;create?:boolean}>(),[masterRevision,setMasterRevision]=useState(0);
  const [masterView,setMasterView]=useState('groups'),[stockView,setStockView]=useState('summary'),[misView,setMisView]=useState('');
  const [showSections,setShowSections]=useState(false);
  const [goTo,setGoTo]=useState(false),[bankView,setBankView]=useState('menu');
  const [company,setCompany]=useState(accountingCompany);
  const [companies,setCompanies]=useState<CompanyChoice[]>([]);
  const [sectionTrail, setSectionTrail] = useState(['Overview']);
  const tab = sectionTrail.at(-1) ?? 'Overview';
  const previousSection = sectionTrail.at(-2);
  const setTab = (section: string) => setSectionTrail(trail => {
    if (section === trail.at(-1)) return trail;
    return section === 'Overview' ? ['Overview'] : [...trail, section];
  });
  const goBack = useCallback(() => setSectionTrail(trail => trail.length > 1 ? trail.slice(0, -1) : trail), []);
  const [error,setError]=useState(''), [notice,setNotice]=useState(''), [busy,setBusy]=useState(false);
  const [reportLoading,setReportLoading]=useState(false);
  useEffect(()=>{if(nativeMaster||chartEdit)setError('');},[nativeMaster,chartEdit]);
  const [start,setStart]=useState(today().slice(0,7)+'-01'), [end,setEnd]=useState(today()), [party,setParty]=useState(''), [ledgerAccount,setLedgerAccount]=useState('');
  useEffect(()=>{if(tab==='Analysis'&&(party||ledgerAccount)){setParty('');setLedgerAccount('');}},[tab,party,ledgerAccount]);
  const [analysisView,setAnalysisView]=useState('home');
  const [reportType,setReportType]=useState('Profit & Loss');
  const [reportHistory,setReportHistory]=useState<string[]>([]);
  const openReportWithin=(name:string)=>{
    if(name!==reportType){setReportHistory(h=>[...h,reportType]);setReportType(name);}
  };
  const closeReport=()=>{
    if(reportHistory.length){setReportType(reportHistory[reportHistory.length-1]);setReportHistory(h=>h.slice(0,-1));}
    else goBack();
  };
  const requestBack=useCallback(()=>{
    if(busy)return;
    if(tab==='Transactions')window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'quit'}));
    else if(tab==='Reports' && reportHistory.length){
      setReportType(reportHistory[reportHistory.length-1]);setReportHistory(h=>h.slice(0,-1));
    }
    else goBack();
  },[busy,tab,goBack,reportHistory]);
  const [kind,setKind]=useState('receipt'), [command,setCommand]=useState('');
  const [duplicateVoucher,setDuplicateVoucher]=useState<DayBookVoucher>();
  const [dayBookSelected,setDayBookSelected]=useState<number|null>(null);
  const [correcting,setCorrecting]=useState(false);
  const [resumeDraft,setResumeDraft]=useState<DayBookDraft>();
  const [salePayment,setSalePayment]=useState('credit'), [saleCashAccount,setSaleCashAccount]=useState('');
  const [purchasePayment,setPurchasePayment]=useState('credit'), [purchaseCashAccount,setPurchaseCashAccount]=useState('');
  const [purchaseMethod,setPurchaseMethod]=useState('');
  const [addingSupplier,setAddingSupplier]=useState(false), [supplierName,setSupplierName]=useState('');
  const [masterRates] = useSharedEntry<ExchangeRate[]>('exchange-rates', []);
  const [fields,setFields]=useState<Record<string,string>>({date:today(),number:'',currency:'',fx:'1',party:'',cashAccount:'1100',amount:'',notes:'',cashClass:'operating',fromAccount:'1100',toAccount:'1200',document:'',item:'',unit:'kg',quantity:'',value:'',contra:'2300'});
  const [salesItems,setSalesItems]=useState<Item[]>([emptyItem()]);
  const [purchaseItems,setPurchaseItems]=useState<Item[]>([emptyItem()]);
  const [expenseItems,setExpenseItems]=useState<Item[]>([emptyItem()]);
  const [allocations,setAllocations]=useState<Allocation[]>([]);
  const [receiptMode,setReceiptMode]=useState('advance');
  const [receiptLookup,setReceiptLookup]=useState<{key:string; invoices:ReceiptInvoice[]; error:string}|null>(null);
  const [receiptLookupRevision,setReceiptLookupRevision]=useState(0);
  const [items,setItems] = kind === 'invoice'
    ? [salesItems,setSalesItems] as const
    : kind === 'bill' ? [purchaseItems,setPurchaseItems] as const : [expenseItems,setExpenseItems] as const;
  const rawPurchaseChoices = !rawLoading && !rawError ? rawMaterials : [];
  const saleStock = tab === 'Transactions' && kind === 'invoice' && !finishedLoading && !finishedError
    ? finishedProducts.map(product => ({ product, onHand: finishedBalance(product, finishedMovements).currentStock }))
        .filter(({ onHand }) => onHand !== null && onHand > 0)
    : [];
  const [openLines,setOpenLines]=useState([{account:'1100',debit:'',credit:'',party:''},{account:'3100',debit:'',credit:'',party:''}]);
  const [setup,setSetup]=useState({company:'',currency:'',startDate:today(),fiscalMonth:'1'});
  const [ledgerSearch,setLedgerSearch]=useState<{kind:string;value:string}|null>(null);
  const [queueErrors,setQueueErrors]=useState<Record<string,string>>({});
  const [queueInputs,setQueueInputs]=useState<Record<string,{value:string;fx:string;party:string}>>({});
  const [purchases,setPurchases]=useState<Purchase[]>([]),[selectedPurchase,setSelectedPurchase]=useState(''),[billQty,setBillQty]=useState<Record<string,string>>({});
  const [billTaxes,setBillTaxes]=useState<Record<string,string>>({});
  const [search,setSearch]=useState('');
  const update=(k:string,v:string)=>setFields(p=>({...p,[k]:v,...(k==='currency'?{fx:v===boot?.book?.currency?'1':''}:{})}));
  const load=useCallback(async()=>{
    const seq=++sequence.current;setError('');setReportLoading(true);
    selectAccountingCompany(company);
    try {
      const b=(await api.get<Bootstrap>('/accounting/setup/')).data; if(seq!==sequence.current)return;setBoot(b);
      if (b.book) {
        const cs=await api.get<CompanyChoice[]>('/accounting/companies/');if(seq!==sequence.current)return;setCompanies(cs.data);
        const [r,q,p]=await Promise.all([api.get<Report>('/accounting/reports/',{params:{start,end,party,account:ledgerAccount}}),api.get<Queue[]>('/accounting/posting-queue/'),company===1?api.get<Purchase[]>('/accounting/purchase-bills/'):Promise.resolve({data:[] as Purchase[]})]);
        if(seq!==sequence.current)return;setReport(r.data);setQueue(q.data);setPurchases(p.data);
      }
    } catch(e) {if(seq===sequence.current){setError(msg(e));setReport(null);}}
    finally {if(seq===sequence.current)setReportLoading(false);}
  },[start,end,party,ledgerAccount,company]);
  useEffect(()=>{void load();},[load]);
  const run=async(action:()=>Promise<unknown>,success:string)=>{
    if(busy)return false;setBusy(true);setError('');setNotice('');
    try {await action();setNotice(success);await load();return true;}catch(e){setError(msg(e));return false;}finally{setBusy(false);}
  };
  const switchCompany=(id:number,keepDayBook=false)=>{if(busy)return;if(id===company){if(!keepDayBook)setTab('Overview');return;}sequence.current++;selectAccountingCompany(id);setCompany(id);setBoot(null);setReport(null);setParty('');setLedgerAccount('');setFields({date:today(),fx:'1',currency:'',number:'',notes:'',cashClass:'operating'});setAllocations([]);setLedgerSearch(null);setCommand('');setQueueInputs({});setQueueErrors({});if(!keepDayBook)setTab('Overview');};
  const openSection=(value:string,reportName?:string)=>{if(value==='MIS'&&reportName==='Stock Summary'){setStockView('summary');setTab('Stock workspace');return;}if(value==='MIS'&&reportName==='Ratio Analysis'){if(tab==='Reports')openReportWithin(reportName);else{setReportHistory([]);setReportType(reportName);}setTab('Reports');return;}setTab(value);if(value==='Analysis')setAnalysisView(reportName==='dashboard'?'home':'registers');else if(value==='MIS')setMisView(reportName??'');else if(value==='Banking')setBankView(reportName??'menu');else if(reportName){if(value==='Reports'&&tab==='Reports')openReportWithin(reportName);else{if(value==='Reports')setReportHistory([]);setReportType(reportName);}}};
  const openVoucher=(value:string)=>{setCorrecting(false);setDuplicateVoucher(undefined);setResumeDraft(undefined);changeKind(value);setTab('Transactions');};
  const voucherSaved=async()=>{
    await load();
    if(correcting){setCorrecting(false);setDuplicateVoucher(undefined);goBack();}
  };
  const navigateTo=(d:Destination)=>{setGoTo(false);if(d.voucher){if(boot?.canWrite)openVoucher(d.voucher);return;}
    if(d.section==='Masters'&&d.view)setMasterView(d.view);
    if(d.section==='Stock workspace'&&d.view)setStockView(d.view);
    openSection(d.section,['Reports','MIS','Banking','Analysis'].includes(d.section)?d.view:undefined);};
  useEffect(()=>{
    const handler=(event:KeyboardEvent)=>{if(event.defaultPrevented||document.querySelector('dialog[open]'))return;
      if(event.key==='Escape'){
        if(goTo){setGoTo(false);return;}
        if(event.target instanceof HTMLSelectElement)return;
        // Screen-specific handlers get the first opportunity to close a picker or drill-down.
        window.setTimeout(()=>{if(!event.defaultPrevented)requestBack();},0);
        return;
      }if(event.altKey&&event.key==='F2'){event.preventDefault();setShowPeriod(true);return;}if(event.altKey&&event.key.toLowerCase()==='k'){event.preventDefault();setTab('Companies');return;}if(event.key==='F11'||event.key==='F12'){event.preventDefault();setTab('Setup');return;}if(event.altKey&&event.key.toLowerCase()==='g'){event.preventDefault();setGoTo(true);return;}const alternate:Record<string,string>=event.altKey&&!event.ctrlKey?{F5:'debit-note',F6:'credit-note',F7:'stock-journal',F8:'delivery',F9:'receipt-note'}:event.ctrlKey&&!event.altKey?{F7:'physical',F8:'sale-order',F9:'purchase-order'}:{};if(alternate[event.key]&&boot?.book&&!busy&&boot.canWrite){event.preventDefault();openVoucher(alternate[event.key]);return;}if(event.altKey||event.ctrlKey||event.metaKey)return;if(event.key==='F2'){event.preventDefault();if(tab==='Transactions'){document.querySelector<HTMLInputElement>('[aria-label="Voucher date"]')?.focus();return;}setShowPeriod(true);setTimeout(()=>document.querySelector<HTMLInputElement>('.finance-period input:not([aria-hidden=true])')?.focus(),0);return;}if(event.key==='F3'){event.preventDefault();setTab('Companies');return;}const map:Record<string,string>={F4:'transfer',F5:'payment',F6:'receipt',F7:'journal',F8:'invoice',F9:'bill'};if(map[event.key]&&boot?.book&&!busy&&boot.canWrite){event.preventDefault();openVoucher(map[event.key]);}};
    window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);
  },[boot?.book,busy,goTo,tab,requestBack]);
  const changeKind=(value:string)=>{setAddingSupplier(false);setSupplierName('');setReceiptMode('advance');setKind(value);setFields(p=>({...p,ledgerAccount:'',voucherType:'',...(['journal','opening','transfer'].includes(value)?{currency:'',fx:'1'}:{})}));setCommand('');setAllocations([]);setNotice('');};
  const saveSupplier = async () => {
    const name = supplierName.trim();
    if (!name) return;
    await run(async()=>{
      const {data:saved} = await api.post<{id:number;name?:string}>('/accounting/masters/parties/',{
        kind:'supplier', name, reuseSupplier:true,
      });
      setBoot(current=>current && (current.parties.some(p=>p.id===saved.id) ? current : {
        ...current, parties:[...current.parties,{id:saved.id,name:saved.name??name,kind:'supplier'}],
      }));
      update('party',String(saved.id));
      setCommand('');
      setAddingSupplier(false);
      setSupplierName('');
    },'Supplier ledger ready and selected.');
  };
  const cashSale = boot?.supportsManualCashSales && kind === 'invoice' && salePayment === 'cash';
  const paidPurchase = boot?.supportsPaidPurchases && kind === 'bill' && purchasePayment === 'cash';
  const voucherDate = kind === 'opening' ? boot?.book?.startDate : fields.date;
  const partyChoices=boot?.parties.filter(p=>kind==='payment'||p.kind===(['invoice','receipt'].includes(kind)?'customer':'supplier'))??[];
  const voucherParty=partyChoices.some(p=>String(p.id)===fields.party)?fields.party:'';
  const paymentParty=partyChoices.find(p=>String(p.id)===voucherParty);
  const paymentAccount=kind==='payment'?boot?.accounts.find(a=>a.code===fields.ledgerAccount):undefined;
  const voucherCurrency=fields.currency || boot?.book?.currency;
  const hasReceiptModes=kind==='receipt'&&!!boot?.receiptModes?.length;
  const againstReceipt=hasReceiptModes&&receiptMode==='against-ref';
  const receiptDate=fields.date;
  const receiptLookupKey=tab==='Transactions'&&boot?.canWrite&&againstReceipt&&voucherParty&&voucherCurrency&&receiptDate
    ? JSON.stringify([voucherParty,voucherCurrency,receiptDate,receiptLookupRevision]) : '';
  const receiptInvoices=receiptLookupKey&&receiptLookup?.key===receiptLookupKey ? receiptLookup : null;
  const allocatableInvoices=receiptInvoices?.invoices.filter(invoice=>invoice.currency===voucherCurrency&&Number(invoice.outstanding)>0)??[];
  useEffect(()=>{
    if(!receiptLookupKey)return;
    const controller=new AbortController();
    void api.get<ReceiptInvoice[]>('/accounting/receipt-invoices/', {
      params:{customer:voucherParty,currency:voucherCurrency,date:receiptDate,history:true},signal:controller.signal,
    }).then(({data})=>{
      if(!controller.signal.aborted)setReceiptLookup({key:receiptLookupKey,invoices:data,error:''});
    }).catch(cause=>{
      if(!controller.signal.aborted)setReceiptLookup({key:receiptLookupKey,invoices:[],error:msg(cause)});
    });
    return ()=>controller.abort();
  },[receiptLookupKey,voucherParty,voucherCurrency,receiptDate]);
  const fxCurrency = tab === 'Purchase Bills' ? purchases.find(p=>String(p.id)===selectedPurchase)?.currency : voucherCurrency;
  const managedFx = usesUsdMaster(fxCurrency,boot?.book?.currency) || (!!fxCurrency && fxCurrency === boot?.book?.currency);
  const effectiveFx = managedFx ? (fields.fx || masterExchangeRate(masterRates,fxCurrency ?? '',boot?.book?.currency ?? '',fields.date)) : fields.fx;
  const submit=async(e:FormEvent)=>{
    e.preventDefault();
    if(kind==='bill' && addingSupplier)return;
    if(managedFx&&!effectiveFx){setError('Save a USD exchange rate in Masters effective on or before this date.');return;}
    if(['invoice','bill','receipt','payment'].includes(kind)&&!voucherParty&&!(kind==='payment'&&fields.ledgerAccount)&&(!cashSale||(ledgerSearch?.kind===kind&&!!ledgerSearch.value.trim()))){setError('Select an existing ledger from the dropdown.');return;}
    if(againstReceipt&&(!allocations.length||allocations.some(line=>!allocatableInvoices.some(invoice=>String(invoice.id)===line.bill)))) {
      setError('Select an outstanding invoice for each Against Ref allocation.');
      return;
    }
    if(kind==='invoice' && items.some(line => !saleStock.some(({ product }) => product.id === line.item))) {
      setError('Select a finished-stock item with stock on hand for each sales line.');
      return;
    }
    if(kind==='bill' && items.some(line => line.item && !rawPurchaseChoices.some(material => 'raw:'+material.id === line.item))) {
      setError('Reload the raw material list or select a current raw material for the purchase line.');
      return;
    }
    const id=command || crypto.randomUUID();setCommand(id);
    const p:Row={...fields,fx:effectiveFx,costCentre:fields.costCentre?Number(fields.costCentre):undefined,annualInterestRate:fields.annualInterestRate||'0',ledgerAccount:kind==='payment'?fields.ledgerAccount:undefined,date:voucherDate,voucherType:undefined,costCategory:fields.costCategory?Number(fields.costCategory):undefined,customer:['expense','bill'].includes(kind)&&fields.customer?Number(fields.customer):undefined,commandId:id,kind,currency:fields.currency || boot?.book?.currency,party:voucherParty?Number(voucherParty):undefined};
    if(kind==='invoice'&&boot?.supportsManualCashSales)p.salePayment=salePayment;
    if(kind==='bill'&&boot?.supportsPaidPurchases)p.purchasePayment=purchasePayment;
    if(cashSale)p.cashAccount=saleCashAccount;
    if(paidPurchase) {
      p.cashAccount=purchaseCashAccount;
      if(boot?.purchaseMethods?.length)p.purchaseMethod=purchaseMethod;
    }
    if(['invoice','bill','expense'].includes(kind))p.items=items;
    if(hasReceiptModes)p.receiptMode=receiptMode;
    if(kind==='payment'||(kind==='receipt'&&(!hasReceiptModes||againstReceipt)))p.allocations=allocations.map(a=>({bill:Number(a.bill),itemLine:a.itemLine?Number(a.itemLine):undefined,amount:a.amount}));
    if(['opening','journal'].includes(kind))p.lines=openLines.map(l=>({...l,debit:l.debit||'0',credit:l.credit||'0',party:l.party?Number(l.party):undefined}));
    if(kind==='reverse')p.document=Number(fields.document);
    await run(async()=>{await api.post('/accounting/commands/',p);setCommand('');update('number','');update('notes','');setAllocations([]);if(againstReceipt)setReceiptLookupRevision(n=>n+1);},`Voucher posted for ${voucherDate}.`);
  };
  const deleteVoucher = (id: number) => {
    void run(() => api.delete('/accounting/vouchers/' + id + '/'), 'Voucher deleted.');
  };
  const periods=(mode:string,value:string)=>{
    if(!value)return;
    if(mode==='month'){setStart(value+'-01');const [y,m]=value.split('-').map(Number);setEnd(`${value}-${new Date(y,m,0).getDate()}`);}
    else {const y=Number(value),m=boot?.book?.fiscalMonth??1;setStart(`${y}-${String(m).padStart(2,'0')}-01`);const d=new Date(m===1?y:y+1,m-1,0);setEnd(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`);}
  };
  const label=(name:string,key:string,type='text',required=true)=><label className="text-sm" key={key}>{name}<FormInput className={input} type={type} required={required} placeholder={key==='fx'&&managedFx?'Enter a document-specific rate or use the saved default':undefined} value={key==='fx'?effectiveFx:fields[key]??''} step={type==='number'?'any':undefined} onValueChange={dateValue => update(key,dateValue)} /></label>;
  const accountSelect=(name:string,key:string,choices:Account[])=><label className="text-sm">{name}<select className={input} required value={fields[key]} onChange={e=>update(key,e.target.value)}><option value="">Select account</option>{choices.map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></label>;
  const cash=boot?.accounts.filter(a=>a.cash)??[];
  const expenseAccounts=boot?.accounts.filter(a=>(!a.control&&!a.cash&&['asset','expense'].includes(a.kind))||(kind==='bill'&&a.code.split(':').at(-1)==='2300'))??[];
  let reportRows:Row[]=[];
  if(report){
    const maps:Record<string,Row[]>={'Group Summary':report.groupSummary??[],'Party Group Summary':report.partyGroupSummary??[],'Cost Category Summary':report.costCategorySummary??[],'Profit & Loss':report.profitLoss.accounts,'Balance Sheet':report.balanceSheet.accounts,'Trial Balance':report.trialBalance,'Receipts and Payments':report.receiptsAndPayments?[...report.receiptsAndPayments.receipts.map(r=>({...r,side:'Receipts'})),...report.receiptsAndPayments.payments.map(r=>({...r,side:'Payments'}))]:[],'Cash Flow':Object.entries(report.cashFlow).map(([category,net])=>({category,net})),'Customer Ledger':report.partyBalances.filter(r=>r.kind==='customer'),'Supplier Ledger':report.partyBalances.filter(r=>r.kind==='supplier'),'Sales Report':report.transactions.filter(r=>r.kind==='invoice'),'Purchase Report':report.transactions.filter(r=>r.kind==='bill'),'Expense Report':report.transactions.filter(r=>r.kind==='expense'),'Cash & Bank':report.cashBank,'Inventory Valuation':report.inventory};
    reportRows=maps[reportType]??[];
    if(reportType==='Cash Flow')reportRows=report.cashFlowDetails??reportRows;
    if(search)reportRows=reportRows.filter(r=>Object.values(r).some(v=>String(v??'').toLowerCase().includes(search.toLowerCase())));
  }
  const workspace = <div id="finance-workspace" className="finance-workspace finance-gold" data-screen={tab} data-period-shown={showPeriod} data-navigation={showSections?'open':'closed'}>
    {tab==='Reports'&&['Scenarios','Reversing Journal Register'].includes(reportType)&&boot?.book&&
      <PrimeScenarios key={company+reportType} company={boot.book.company} companyId={company} accounts={boot.accounts} fiscalMonth={boot.book.fiscalMonth} start={start} end={end}
        canWrite={boot.canWrite} initialView={reportType} onPeriod={(a,b)=>{setStart(a);setEnd(b);}}
        onClose={closeReport} onCompany={()=>setTab('Companies')} onGoTo={()=>setGoTo(true)}/>}
    {tab==='Reports'&&reportType==='Ratio Analysis'&&boot?.book&&<PrimeRatioAnalysis company={boot.book.company} companyId={company} start={start} end={end} canConfigure={boot.canConfigure}
      onPeriod={(a,b)=>{setStart(a);setEnd(b);}} onClose={closeReport} onCompany={()=>setTab('Companies')} onGoTo={()=>setGoTo(true)}
      onClassify={()=>{setMisView('Ratio Analysis');setTab('MIS');}} onExport={rows=>exportCsv('ratio-analysis',rows)}/>}
    {tab==='Reports'&&['Funds Flow','Funds Flow Summary'].includes(reportType)&&boot?.book&&<PrimeFundsFlow key={reportType} company={boot.book.company} companyId={company} fiscalMonth={boot.book.fiscalMonth}
      start={start} end={end} initialSummary={reportType==='Funds Flow Summary'} onPeriod={(a,b)=>{setStart(a);setEnd(b);}}
      onClose={closeReport} onCompany={()=>setTab('Companies')} onGoTo={()=>setGoTo(true)} onExport={rows=>exportCsv('funds-flow',rows)}/>}
    {tab==='Reports'&&reportType==='Group Summary'&&report&&boot?.book&&<PrimeGroupSummary company={boot.book.company} groups={boot.groups??[]}
      summary={(report.groupSummary??[]).map(r=>({id:r.id==null?null:Number(r.id),balance:String(r.balance??0),opening:String(r.opening??0)}))}
      ledgers={report.trialBalance.map(r=>({code:String(r.code),name:String(r.name),groupId:r.groupId==null?null:Number(r.groupId),balance:String(r.balance??0),opening:String(r.opening??0)}))}
      start={start} end={end} onPeriod={(a,b)=>{setStart(a);setEnd(b);}} onClose={closeReport} onCompany={()=>setTab('Companies')} onGoTo={()=>setGoTo(true)}
      onCreateGroup={boot.canConfigure?()=>setNativeMaster('groups'):undefined} loading={reportLoading}
      onLedger={code=>{setLedgerAccount(code);setParty('');setTab('Ledgers');}} onExport={rows=>exportCsv('group-summary',rows)}/>}
    {tab==='Reports'&&reportType==='Statistics'&&boot?.book&&<PrimeStatistics company={boot.book.company} companyId={company} fiscalMonth={boot.book.fiscalMonth} start={start} end={end}
      onPeriod={(a,b)=>{setStart(a);setEnd(b);}} onClose={closeReport} onCompany={()=>setTab('Companies')} onGoTo={()=>setGoTo(true)}
      onExport={rows=>exportCsv('statistics',rows)} onMaster={name=>{const stock:Record<string,string>={'Stock Groups':'group','Stock Items':'items','Units':'unit'};
        if(stock[name]){setStockView(stock[name]);setTab('Stock workspace');}else{setMasterView(name==='Groups'?'groups':name==='Ledgers'?'ledgers':name==='Currencies'?'currencies':'voucher-types');setTab('Masters');}}}/>}
    {tab==='Reports'&&reportType==='Receipts and Payments'&&report?.receiptsAndPayments&&boot?.book&&
      <PrimeReceiptsPayments data={report.receiptsAndPayments} company={boot.book.company} currency={report.currency} start={start} end={end}
        onPeriod={(a,b)=>{setStart(a);setEnd(b);}} onCompany={()=>setTab('Companies')} onClose={goBack} onGoTo={()=>setGoTo(true)}
        onLedger={code=>{setLedgerAccount(code);setParty('');setTab('Ledgers');}}
        onParty={id=>{setParty(String(id));setLedgerAccount('');setTab('Ledgers');}}
        onDayBook={()=>{setAnalysisView('registers');setTab('Analysis');}} onExport={rows=>exportCsv('receipts-and-payments',rows)}/>}
    {tab==='Analysis'&&analysisView==='registers'&&boot?.book&&<PrimeDayBook company={boot.book.company}
      documents={report?.documents??[]} drafts={report?.voucherDrafts??[]} companies={companies} accounts={boot.accounts} voucherTypes={boot.voucherTypes??[]} start={start} end={end} loading={!report} canWrite={boot.canWrite}
      selectedId={dayBookSelected} onSelect={setDayBookSelected}
      onSwitchCompany={id=>switchCompany(id,true)} onTypes={()=>{setMasterView('voucher-types');setTab('Masters');}}
      onPeriod={(from,to)=>{setStart(from);setEnd(to);}} onCompany={()=>setTab('Companies')} onGoTo={()=>setGoTo(true)}
      onClose={goBack}
      onCreate={openVoucher} onDuplicate={v=>{setCorrecting(false);setResumeDraft(undefined);setDuplicateVoucher(v);changeKind(v.kind);setTab('Transactions');}}
      onCorrect={v=>{setCorrecting(true);setResumeDraft(undefined);setDuplicateVoucher(v);changeKind(v.kind);setTab('Transactions');}}
      onResume={d=>{setCorrecting(false);setDuplicateVoucher(undefined);setResumeDraft(d);changeKind(d.kind);setTab('Transactions');}} onRefresh={load} onExport={rows=>exportCsv('day-book',rows)} />}
    <header className="gold-topbar prime-topbar"><div className="gold-brand"><strong>NavaPack</strong><span>Accounting</span></div><div className="prime-commandbar"><button onClick={()=>setTab('Companies')}>K: Company</button><button onClick={()=>setMasterIntent('Create')}>Y: Data</button><button onClick={()=>setGoTo(true)}>G: Go To</button><button disabled={!report||!reportRows.length} onClick={()=>exportCsv(reportType,reportRows)}>E: Export</button><button onClick={()=>window.print()}>P: Print</button><button onClick={()=>setShowSections(value=>!value)} aria-expanded={showSections}>More modules</button><Link to="/">N: ERP</Link></div><div className="prime-searchbar"><button onClick={()=>setGoTo(true)}>Find masters, vouchers and reports · Alt+G</button><label className="gold-company-switch"><span>Company</span><select id="accounting-company" aria-label="Current accounting company" disabled={busy} value={company} onChange={e=>switchCompany(Number(e.target.value))}>{companies.length?companies.map(c=><option key={c.id} value={c.id}>{c.company}</option>):<option value={company}>{boot?.book?.company??'Loading company…'}</option>}</select></label></div></header>
    {tab !== 'Overview' && <div className="prime-section-back print:hidden">
      <button type="button" onClick={requestBack}>Back to {previousSection ?? 'Overview'}</button>
    </div>}
    <div className="gold-titlebar"><span>{tab==='Overview'?'Gateway of AccountERP':tab==='Transactions'?(correcting?'Accounting Voucher Alteration':'Accounting Voucher Creation'):tab}</span><span>{boot?.book?.company} · {boot?.book?.currency}</span></div>
    {boot?.book&&tab==='Transactions'&&<aside className="gold-functions prime-voucher-functions" aria-label="Voucher options">
      <button onClick={()=>document.querySelector<HTMLInputElement>('[aria-label="Voucher date"]')?.focus()}><kbd>F2</kbd>Date</button>
      <button onClick={()=>setTab('Companies')}><kbd>F3</kbd>Company</button>
      {([['F4','Contra','transfer'],['F5','Payment','payment'],['F6','Receipt','receipt'],['F7','Journal','journal'],['F8','Sales','invoice'],['F9','Purchase','bill']] as const).map(([key,label,value])=><button key={key} disabled={!boot.canWrite||busy||kind===value} onClick={()=>openVoucher(value)}><kbd>{key}</kbd>{label}</button>)}
      <button onClick={()=>window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'types'}))}><kbd>F10</kbd>Other Vouchers</button>
      <div className="prime-voucher-side-gap"/>
      <button disabled={!['invoice','bill','payment','receipt'].includes(kind)} onClick={()=>window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'mode'}))}><kbd>H</kbd>Change Mode</button>
      <button onClick={()=>window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'details'}))}><kbd>I</kbd>More Details</button>
      <button onClick={()=>window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'related'}))}><kbd>O</kbd>Related Reports</button>
      <div className="prime-voucher-side-gap"/>
      <button disabled={!boot.canWrite||busy} onClick={()=>window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'optional'}))}><kbd>L</kbd>Optional</button>
      <button disabled={!boot.canWrite||busy} onClick={()=>window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'post-dated'}))}><kbd>T</kbd>Post-Dated</button>
      <button onClick={()=>window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'configure'}))}><kbd>F12</kbd>Configure</button>
    </aside>}    {boot?.book&&tab!=='Transactions'&&<aside className="gold-functions" aria-label="Voucher shortcuts"><button onClick={()=>{if(tab==='Transactions'){document.querySelector<HTMLInputElement>('[aria-label="Voucher date"]')?.focus();return;}setShowPeriod(v=>!v);setTimeout(()=>document.querySelector<HTMLInputElement>('.finance-period input:not([aria-hidden=true])')?.focus(),0);}}><kbd>F2</kbd>{tab==='Transactions'?'Date':'Period'}</button><button onClick={()=>setTab('Companies')}><kbd>F3</kbd>Company</button>{[['F4','Contra','transfer'],['F5','Payment','payment'],['F6','Receipt','receipt'],['F7','Journal','journal'],['F8','Sales','invoice'],['F9','Purchase','bill']].map(([key,name,value])=><button key={key} disabled={busy||!boot.canWrite} onClick={()=>openVoucher(value)}><kbd>{key}</kbd>{name}</button>)}<button disabled={busy} onClick={()=>openVoucher('credit-note')}><kbd>Alt+F6</kbd>Credit Note</button><button disabled={busy} onClick={()=>openVoucher('debit-note')}><kbd>Alt+F5</kbd>Debit Note</button>{tab==='Transactions'&&<button onClick={()=>document.querySelector<HTMLSelectElement>('[aria-label="Voucher category"]')?.focus()}><kbd>F10</kbd>Other vouchers</button>}{tab==='Transactions'&&['invoice','bill','receipt','payment'].includes(kind)&&<button onClick={()=>document.querySelector<HTMLButtonElement>('.gold-voucher-modebar button')?.click()}><kbd>Ctrl+H</kbd>Change Mode</button>}<button onClick={()=>setTab('Masters')}><kbd>M</kbd>Masters</button><button onClick={()=>setTab('Outstanding')}><kbd>O</kbd>Outstanding</button><button onClick={goBack}><kbd>Esc</kbd>Back</button></aside>}

    {masterIntent&&<PrimeMasterPicker intent={masterIntent} onClose={()=>setMasterIntent(undefined)} onChoose={(section,view)=>{if(masterIntent==='Create'&&section==='Masters'&&['groups','ledgers'].includes(view)){setMasterIntent(undefined);setNativeMaster(view);return;}if(masterIntent==='Create'&&section==='Stock workspace'){setMasterIntent(undefined);setMasterOverlay({section,view,create:true});return;}if(section==='Masters')setMasterView(view);if(section==='Stock workspace')setStockView(view);setMasterIntent(undefined);if(tab==='Transactions')setMasterOverlay({section,view});else setTab(section);}}/>}
    {nativeMaster&&boot&&<PrimeDialog screenCompany={boot.book?.company??''} title={nativeMaster==='groups'?'Group Creation':'Ledger Creation'} busy={busy} onClose={()=>{setNativeMaster(undefined);setMasterRevision(n=>n+1);}}><PrimeAccountingMaster view={nativeMaster} company={boot.book?.company??''} taxCountry={boot.book?.taxCountry} openingDate={boot.book?.startDate} openingTotal={[...boot.accounts,...boot.parties].reduce((sum,item)=>sum+Number(item.opening_balance||0),0)} groups={boot.groups??[]} busy={busy} canConfigure={boot.canConfigure} error={error} onSave={async(kind,payload)=>run(()=>api.post('/accounting/masters/'+kind+'/',payload),'Master saved.')} /></PrimeDialog>}
    {masterOverlay&&boot&&<PrimeDialog title={masterOverlay.section==='Masters'?'Accounting Master Creation':'Inventory Master Creation'} busy={busy} onClose={()=>{setMasterOverlay(undefined);setMasterRevision(n=>n+1);}}>{masterOverlay.section==='Masters'?<FinanceMasters initialSection={masterOverlay.view} data={boot} accounts={boot.accounts} parties={boot.parties} canWrite={boot.canWrite} canConfigure={boot.canConfigure} busy={busy} onSave={async(kind,payload)=>run(()=>api.post('/accounting/masters/'+kind+'/',payload),'Accounting master saved.')} onImport={()=>void run(()=>api.post('/accounting/import-parties/'),'ERP masters linked.')} />:masterOverlay.section==='Stock workspace'?<FinanceStockWorkspace initialView={masterOverlay.view} initialCreate={masterOverlay.create} onCloseMaster={()=>setMasterOverlay(undefined)} companyName={boot.book.company} onCompany={()=>{setMasterOverlay(undefined);setTab("Companies");}} company={company} parties={boot.parties} canWrite={boot.canWrite} asOf={end} fromDate={start} onExitWorkspace={goBack}/>:<AccountingPlanning company={company} accounts={boot.accounts} categories={boot.costCategories??[]} canWrite={boot.canWrite} start={start} end={end} onChanged={()=>void load()}/>}</PrimeDialog>}
    {goTo&&<PrimeGoTo canWrite={!!boot?.canWrite} onClose={()=>setGoTo(false)} onNavigate={navigateTo}/>}
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}{notice&&<p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">{notice}</p>}
    {!boot&&!error&&<p role="status">Loading accounting…</p>}
    {boot&&!boot.book&&<Card><h2 className="font-semibold">Accounting setup</h2><p className="mt-2 text-sm">Choose the reporting currency and reconciled opening date. These settings are fixed after activation. No old transactions are imported automatically.</p>{boot.canConfigure?<form className="mt-4 space-y-4" onSubmit={e=>{e.preventDefault();void run(()=>api.post('/accounting/setup/',{...setup,fiscalMonth:Number(setup.fiscalMonth),valuation:'weighted-average'}),'Accounting book configured. Enter reconciled opening balances.');}}><fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">{[['Company','company','text'],['Reporting currency (e.g. UGX)','currency','text'],['Accounting cutover date','startDate','date'],['Fiscal year starts in month (1–12)','fiscalMonth','number']].map(([n,k,t])=><label className="text-sm" key={k}>{n}<FormInput required className={input} type={t} min={k==='fiscalMonth'?1:undefined} max={k==='fiscalMonth'?12:undefined} value={setup[k as keyof typeof setup]} onValueChange={dateValue => setSetup({...setup,[k]:k==='currency'?dateValue.toUpperCase():dateValue})} /></label>)}</fieldset><button disabled={busy} className={button}>Activate accounting book</button></form>:<p className="mt-3">An Admin must configure the book.</p>}</Card>}
    {boot?.book&&<>
      <nav className="finance-navigation" aria-label="Accounting sections">{[
        ['Overview','Gateway',ChartNoAxesCombined],['Connections','Connected modules',Layers],['Analysis','Day book',Layers],['Transactions','Vouchers',FileText],
        ['Profitability','Customer profit',CircleDollarSign],['Orders','Uninvoiced orders',Clock3],['Ledgers','Ledgers',BookOpen],
        ['Banking','Banking & cash',Wallet],['MIS','Reports & MIS',ChartNoAxesCombined],['Reports','Statements',ChartNoAxesCombined],['Purchases','Purchase & suppliers',FileText],['Apply Advances','Advances',Wallet],['Purchase Bills','Supplier bills',FileText],
        ['Stock workspace','Inventory',Layers],['Inventory','Valuation',Layers],['Posting Queue','Posting queue',Clock3],['Masters','Masters',BookOpen],['Companies','Companies',BookOpen],['Returns','Debit / Credit notes',FileText],['Planning','Cost centres & budgets',Layers],['Outstanding','Outstanding & interest',Clock3],['Setup','Settings',Settings2]
      ].map(([key,label,Icon])=>{const SectionIcon=Icon as typeof Wallet;const value=String(key);return <button key={value} aria-current={tab===value?'page':undefined} onClick={()=>{setTab(value);if(value==='Analysis')setAnalysisView('registers');if(value==='Transactions'&&!voucherCategories.some(([category])=>category===kind))changeKind('receipt');setCommand('');}}><SectionIcon size={16}/>{String(label)}{value==='Posting Queue'&&queue.length>0&&<span className="finance-count">{queue.length}</span>}</button>;})}</nav>
      <Card className="finance-period"><div className="finance-filter-row"><label className="text-sm">From<DateInput className={input} value={start} onValueChange={dateValue => setStart(dateValue)} /></label><label className="text-sm">Through<DateInput className={input} value={end} onValueChange={dateValue => setEnd(dateValue)} /></label><label className="text-sm">Month<input className={input} type="month" onChange={e=>periods('month',e.target.value)} /></label><label className="text-sm">Fiscal year starting<NumberInput className={input} min="1900" max="9998" placeholder="Year" onChange={e=>periods('year',e.target.value)} /></label><button className={button} disabled={busy} onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div><p className="mt-3 text-xs text-gray-500">Statements use posted records in {boot.book.currency}. Ledgers include the opening balance before the selected range. {boot.book.closedThrough&&`Closed through ${formatDisplayDate(boot.book.closedThrough)}.`}</p></Card>
      {!!queue.length&&<div className="prime-posting-notice">
        <p role="status">{queue.length} operational {queue.length===1?'record still needs':'records still need'} accounting review. Financial statements exclude unposted records.</p>
        {tab!=='Posting Queue'&&<button type="button" className="font-semibold underline" onClick={()=>setTab('Posting Queue')}>Open Posting Queue</button>}
      </div>}
      {tab==='Reports'&&reportType!=='Profit & Loss'&&<label className="block max-w-md text-sm">Filter report by customer, supplier, product or category<input className={input} value={search} onChange={e=>setSearch(e.target.value)}/></label>}
      {tab==='Purchase Bills'&&selectedPurchase&&<Card><h3 className="font-semibold">Recoverable supplier tax per billed line</h3><p className="mt-2 text-sm">Enter actual recoverable input tax from the supplier bill. Leave zero for untaxed lines; nonrecoverable taxes must be classified as cost rather than input tax.</p><div className="mt-3 grid gap-3 sm:grid-cols-3">{purchases.find(p=>String(p.id)===selectedPurchase)?.lines.map(l=><label className="text-sm" key={l.id}>{l.description}<NumberInput className={input} min="0" step="0.01" value={billTaxes[String(l.id)]??'0'} onChange={e=>setBillTaxes({...billTaxes,[String(l.id)]:e.target.value})}/></label>)}</div></Card>}
      {tab==='Posting Queue'&&<button className={button} disabled={busy||!boot.canWrite} onClick={()=>void run(()=>api.post('/accounting/capture-sources/'),'Saved operational records captured; review the queue for missing inputs.')}>Capture existing operational records since cutover</button>}
      {tab==='Apply Advances'&&<Card><h2 className="font-semibold">Apply an existing receipt / payment to a bill</h2><p className="mt-2 text-sm">Use this when an advance was received or paid before the invoice. No cash is recorded a second time. Select a date range containing the original payment and bill.</p><form className="mt-4 space-y-4" onSubmit={e=>{e.preventDefault();const payment=report?.documents.find(d=>String(d.id)===fields.paymentDocument);if(!payment)return;const id=command||crypto.randomUUID();setCommand(id);void run(async()=>{await api.post('/accounting/commands/',{commandId:id,kind:'allocate',number:fields.number,date:fields.date,currency:payment.currency,fx:String(payment.fx),party:payment.party,paymentDocument:payment.id,allocations:[{bill:Number(fields.bill),itemLine:fields.itemLine?Number(fields.itemLine):undefined,amount:fields.allocationAmount}]});setCommand('');},'Advance allocated; bill and party balances updated.');}}><fieldset disabled={busy||!boot.canWrite} className="grid gap-4 sm:grid-cols-3">{label('Allocation reference','number')}{label('Allocation date','date','date')}<label className="text-sm">Original payment<select className={input} required value={fields.paymentDocument??''} onChange={e=>{update('paymentDocument',e.target.value);update('bill','');}}><option value="">Select unapplied payment</option>{report?.documents.filter(d=>['receipt','payment'].includes(d.kind)&&!d.reversed&&Number(d.unallocated)>0).map(d=><option key={d.id} value={d.id}>{d.number} · {String(d.partyName)} · {d.currency} {String(d.unallocated)}</option>)}</select></label><label className="text-sm">Bill / invoice<select className={input} required value={fields.bill??''} onChange={e=>update('bill',e.target.value)}><option value="">Select bill</option>{report?.documents.filter(d=>{const p=report.documents.find(p=>String(p.id)===fields.paymentDocument);return p&&d.kind===(p.kind==='receipt'?'invoice':'bill')&&d.party===p.party&&d.currency===p.currency&&!d.reversed&&Number(d.outstanding)>0;}).map(d=><option key={d.id} value={d.id}>{d.number} · {d.outstanding}</option>)}</select></label><label className="text-sm">Specific purchased item (optional)<select className={input} value={fields.itemLine??''} onChange={e=>update('itemLine',e.target.value)}><option value="">Whole bill</option>{report?.documents.find(d=>String(d.id)===fields.bill)?.items.map(i=><option key={i.id} value={i.id}>{i.description}</option>)}</select></label>{label('Amount applied','allocationAmount','number')}<button className={button}>Apply advance</button></fieldset></form></Card>}
      {tab==='Setup'&&<PrimeCompanyFeatures/>}
    {tab==='Setup'&&<Card><h2 className="font-semibold">LED account mapping</h2><p className="mt-2 text-sm">Confirm the liability account for the existing commercial LED calculation. This mapping does not set a tax rate or infer statutory treatment.</p><form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();void run(()=>api.post('/accounting/tax-mapping/',{ledAccount:fields.ledAccount}),'LED liability mapping saved. Retry affected source invoices in Posting Queue.');}}><label className="text-sm">LED liability account<select className={input} required value={fields.ledAccount??''} onChange={e=>update('ledAccount',e.target.value)}><option value="">Select liability account</option>{boot.accounts.filter(a=>a.kind==='liability').map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></label><button className={button} disabled={busy||!boot.canConfigure}>Save mapping</button></form></Card>}
      {tab==='Analysis'&&report&&analysisView!=='registers'&&<><nav className="flex flex-wrap gap-3" aria-label="Analysis views">{[['home','Analysis home'],['registers','Day book & registers'],['cash-flow','Cash Flow']].map(([value,label])=><button className={button+(analysisView===value?' bg-navy text-white':'')} key={value} aria-pressed={analysisView===value} onClick={()=>setAnalysisView(value)}>{label}</button>)}</nav>{analysisView==='home'?<FinanceAnalysisHome report={report} start={start} end={end} onReport={name=>{setReportType(name);setSearch('');setTab('Reports');}} onAccount={code=>{setLedgerAccount(code);setParty('');setTab('Ledgers');}} />:analysisView==='cash-flow'?<CashFlowView report={report} start={start} end={end}/>:<FinanceAnalysis asOf={end} voucherTypes={boot.voucherTypes??[]} onAccount={code=>{setLedgerAccount(code);setParty('');setTab('Ledgers');}} documents={report.documents} parties={boot.parties} currency={report.currency} onCreate={value=>{changeKind(value);setTab('Transactions');}} onLedger={value=>{setParty(value);setLedgerAccount('');setTab('Ledgers');}} onExport={rows=>exportCsv('voucher-register',rows)} />}</>}

      {tab==='Connections'&&<AccountERPConnections pending={queue.length} onSection={setTab}/> }
      {tab==='Overview'&&<PrimeGateway onMaster={setMasterIntent} lastEntry={report?.documents.map(row=>row.date).sort().at(-1)} company={boot.book.company} currency={boot.book.currency} start={start} end={end} onOpen={openSection} onVoucher={openVoucher}/>}
      {tab==='Companies'&&<AccountingCompanies key={company} onBack={goBack} current={company} companies={companies} onSelect={id=>{switchCompany(id,true);goBack();}} onReload={async()=>setCompanies((await api.get<CompanyChoice[]>('/accounting/companies/')).data)} canConfigure={boot.canConfigure}/>}
      {tab==='Banking'&&<PrimeBanking key={company+'-'+bankView} initialView={bankView} company={company} companyName={boot.book.company}
        start={start} end={end} accounts={boot.accounts} parties={boot.parties} canWrite={boot.canWrite} canConfigure={boot.canConfigure}
        onPeriod={(a,b)=>{setStart(a);setEnd(b);}} onClose={goBack} onCompany={()=>setTab('Companies')} onGoTo={()=>setGoTo(true)}
        onOpen={setTab} onChanged={()=>void load()}/>}
      {tab==='MIS'&&<FinanceMIS initialReport={misView} key={`${company}-${misView}`} company={company} start={start} end={end} canConfigure={boot.canConfigure} onOpen={setTab} onStockSummary={()=>{setStockView('summary');setTab('Stock workspace');}}/>}
      {tab==='Purchases'&&<FinancePurchases key={company} company={company} start={start} end={end} canWrite={boot.canWrite} canConfigure={boot.canConfigure} onOpen={value=>{if(value==='Transactions')changeKind('payment');setTab(value);}} onSaved={()=>void load()}/>}
      {tab==='Stock workspace'&&<FinanceStockWorkspace initialView={stockView} companyName={boot.book.company} onCompany={()=>setTab("Companies")} key={`${company}-${stockView}`} company={company} parties={boot.parties} canWrite={boot.canWrite} asOf={end} fromDate={start} onExitWorkspace={goBack}/>}
      {tab==='Planning'&&<AccountingPlanning key={company} company={company} accounts={boot.accounts} categories={boot.costCategories??[]} canWrite={boot.canWrite} start={start} end={end} onChanged={()=>void load()}/>}
      {tab==='Outstanding'&&<AccountingOutstanding company={company} asOf={end}/>}
      {tab==='Returns'&&<AccountingReturns key={company} company={company} canWrite={boot.canWrite} onPosted={()=>void load()}/>}

      {tab==='Profitability'&&report&&<CustomerProfitability data={report.customerProfit} costs={report.assignableCosts??[]} parties={boot.parties} currency={report.currency} canWrite={boot.canWrite} busy={busy} onLedger={value=>{setParty(value);setLedgerAccount('');setTab('Ledgers');}} onExport={rows=>exportCsv('customer-profit',rows)} onAssign={async values=>{const id=command||crypto.randomUUID();setCommand(id);return run(async()=>{await api.post('/accounting/commands/',{...values,kind:'assign-cost',customer:Number(values.customer),sourceLine:Number(values.sourceLine),currency:report.currency,fx:'1',commandId:id});setCommand('');},'Cost assigned. Customer profitability updated.');}}/>}
      {tab==='Masters'&&['groups','ledgers'].includes(masterView)&&<PrimeChartList key={company} company={boot.book.company} startDate={boot.book.startDate}
        groups={boot.groups??[]} initialView={masterView as 'groups'|'ledgers'} canEdit={boot.canConfigure}
        ledgers={[...boot.accounts.map(a=>({key:'account:'+a.code,name:a.name,groupId:a.group_id??null,balance:String(a.opening_balance??0)})),...boot.parties.map(p=>({key:'party:'+p.id,name:p.name,groupId:p.group_id??null,balance:String(p.opening_balance??0)}))]}
        onEdit={setChartEdit} onCreate={setNativeMaster} onClose={goBack}
        onCompany={()=>setTab('Companies')} onGoTo={()=>setGoTo(true)} onOther={()=>setMasterIntent('Alter')} />}
      {tab==='Masters'&&!['groups','ledgers'].includes(masterView)&&<FinanceMasters initialSection={masterView} key={`${company}-${masterView}`} data={boot} accounts={boot.accounts} parties={boot.parties} canWrite={boot.canWrite} canConfigure={boot.canConfigure} busy={busy} onSave={async(kind,payload)=>run(()=>api.post('/accounting/masters/'+kind+'/',payload),'Accounting master saved.')} onImport={()=>void run(()=>api.post('/accounting/import-parties/'),'Canonical parties linked to accounting.')} />}
      {chartEdit&&boot&&<PrimeDialog screenCompany={boot.book?.company??''} title={chartEdit.startsWith('group:')?'Group Alteration (Secondary)':'Ledger Alteration (Secondary)'} busy={busy} onClose={()=>{setChartEdit(undefined);setMasterRevision(n=>n+1);}}>
        <PrimeAccountingMaster view={chartEdit.startsWith('group:')?'groups':'ledgers'} company={boot.book?.company??''} taxCountry={boot.book?.taxCountry} openingDate={boot.book?.startDate} openingTotal={[...boot.accounts,...boot.parties].reduce((sum,item)=>sum+Number(item.opening_balance||0),0)} groups={boot.groups??[]} busy={busy} canConfigure={boot.canConfigure} error={error}
          editing={chartEdit.startsWith('group:') ? {group:boot.groups?.find(g=>g.id===Number(chartEdit.slice(6)))} : chartEdit.startsWith('party:')
            ? {ledgerType:'party',ledger:boot.parties.find(p=>p.id===Number(chartEdit.slice(6)))}
            : {ledgerType:'account',ledger:boot.accounts.find(a=>a.code===chartEdit.slice(8))}}
          onSave={async(kind,payload)=>{const ok=await run(()=>api.post('/accounting/masters/'+kind+'/',payload),'Accounting master saved.');if(ok&&kind.endsWith('-update')){setChartEdit(undefined);setMasterRevision(n=>n+1);}return ok;}} />
      </PrimeDialog>}
      {tab==='Orders'&&report&&<UninvoicedOrders data={report.orderCommitments} onExport={rows=>exportCsv('uninvoiced-orders',rows)}/>}
      {tab==='Transactions'&&!['expense','opening','reverse'].includes(kind)&&<FinanceVoucherEntry masterRevision={masterRevision} key={company+'-'+(correcting?'correct-':'')+(resumeDraft?'draft'+resumeDraft.id:duplicateVoucher?.id??'new')} correcting={correcting} duplicate={duplicateVoucher} resume={resumeDraft} company={company} kind={kind} onClose={goBack} onKindChange={value=>{if(correcting&&value!==kind){setCorrecting(false);setDuplicateVoucher(undefined);}changeKind(value);}} onSaved={voucherSaved} onBusy={setBusy} parentBusy={busy} canWrite={boot.canWrite} onMasters={()=>setMasterIntent('Create')} onTypes={()=>setMasterOverlay({section:'Masters',view:'voucher-types'})} onRelated={()=>{setParty('');setLedgerAccount('');setAnalysisView('registers');setTab('Analysis');}}/>}
      {tab==='Transactions'&&['expense','opening','reverse'].includes(kind)&&<>
        <Card>
          <h2 className="font-semibold">Create voucher</h2>
          <p className="mt-2 text-xs text-gray-500">Use this form for manual vouchers. Existing operational invoices and receipts post through their source events. Enter purchase tax explicitly after confirming recoverability.</p>
          <form onSubmit={e=>void submit(e)} className="mt-4 space-y-4">
            <fieldset disabled={busy||!boot.canWrite} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-sm">Company<input className={input} value={boot.book.company} readOnly /></label>
                <label className="text-sm">Voucher category
                  <select className={input} value={kind} onChange={e=>changeKind(e.target.value)}>
                    {voucherCategories.map(([value, name])=><option key={value} value={value}>{name}</option>)}
                  </select>
                </label>
                <label className="text-sm">Voucher date
                  <DateInput className={input}  required min={boot.book.startDate}
                    value={voucherDate} readOnly={kind==='opening'} onValueChange={dateValue => update('date',dateValue)} />
                </label>
              </div>
              <p className="text-xs text-gray-500">
                {kind==='opening' ? 'Opening balances use the accounting cutover date.' : `Choose a date on or after ${boot.book.startDate} in an open accounting period.`}
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><label className="text-sm">Cost category<select className={input} value={fields.costCategory??''} onChange={e=>update('costCategory',e.target.value)}><option value="">Uncategorised</option>{(boot.costCategories??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{label(kind==='bill'?'Supplier invoice or receipt number':hasReceiptModes&&receiptMode==='new-ref'?'New receipt reference':'Document number','number')}<label className="text-sm">Currency<select className={input} disabled={['journal','opening','transfer'].includes(kind)} value={fields.currency} onChange={e=>{update('currency',e.target.value);update('fx',e.target.value?'':'1');setCommand('');}}><option value="">{boot.book.currency} · Reporting currency</option>{[...new Set([...(boot.currencies??[]).map(c=>c.code),...(report?.documents??[]).map(d=>d.currency),...(fields.currency?[fields.currency]:[])])].filter(c=>c!==boot.book?.currency).map(c=><option key={c} value={c}>{c} · {boot.currencies?.find(v=>v.code===c)?.name??c}</option>)}</select></label>{label('FX: reporting currency per 1 transaction currency','fx','number')}
          <label className="text-sm">Cost centre<select className={input} value={fields.costCentre??''} onChange={e=>{const centre=boot.costCentres?.find(c=>String(c.id)===e.target.value);update('costCentre',e.target.value);if(centre)update('costCategory',String(centre.category_id));}}><option value="">Unassigned</option>{boot.costCentres?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {kind==='invoice'&&label('Salesperson','salesperson','text',false)}
          {['invoice','bill'].includes(kind)&&<>{label('Due date','dueDate','date',false)}{label('Agreed annual interest rate (%)','annualInterestRate','number',false)}</>}
          {hasReceiptModes&&<label className="text-sm">Receipt allocation
            <select className={input} value={receiptMode} onChange={e=>{
              setReceiptMode(e.target.value);
              setAllocations([]);
              setReceiptLookupRevision(n=>n+1);
            }}>
              {boot.receiptModes?.map(mode=><option key={mode.value} value={mode.value}>{mode.label}</option>)}
            </select>
            <span className="mt-1 block text-xs text-gray-500">{receiptModeHelp[receiptMode]}</span>
          </label>}
          {kind==='invoice'&&boot.supportsManualCashSales&&<label className="text-sm">Sale payment
            <select className={input} value={salePayment} onChange={e=>setSalePayment(e.target.value)}>
              <option value="credit">Credit sale</option>
              <option value="cash">Cash sale (paid in full)</option>
            </select>
          </label>}
          {kind==='bill'&&boot.supportsPaidPurchases&&<label className="text-sm">Purchase payment
            <select className={input} value={purchasePayment} onChange={e=>setPurchasePayment(e.target.value)}>
              <option value="credit">Credit purchase</option>
              <option value="cash">Paid in full</option>
            </select>
          </label>}
          {['invoice','bill','receipt','payment'].includes(kind)&&<div className="text-sm">
            <label htmlFor="voucher-party-ledger">{kind==='payment'?'Payment ledger':['invoice','receipt'].includes(kind)?'Customer ledger':'Supplier ledger'}</label>
            <SearchSelect inputId="voucher-party-ledger" label={kind==='payment'?'Payment ledger':['invoice','receipt'].includes(kind)?'Customer ledger':'Supplier ledger'}
              value={paymentAccount?.name??(voucherParty?partyChoices.find(p=>String(p.id)===voucherParty)?.name??'':ledgerSearch?.kind===kind?ledgerSearch.value:'')}
              options={[...partyChoices.map(p=>({id:'party:'+p.id,name:p.name,detail:(p.kind==='customer'?'Customer':'Supplier')+' · '+(boot.groups?.find(g=>g.id===p.group_id)?.name??'')})),...(kind==='payment'?boot.accounts.map(a=>({id:'account:'+a.code,name:a.name,detail:a.code+' · '+(boot.groups?.find(g=>g.id===a.group_id)?.name??a.kind)})):[])]}
              onChange={value=>{setLedgerSearch({kind,value});update('party','');update('ledgerAccount','');setAllocations([]);}}
              onSelect={option=>{setLedgerSearch(null);update('party',option.id.startsWith('party:')?option.id.slice(6):'');update('ledgerAccount',option.id.startsWith('account:')?option.id.slice(8):'');setAllocations([]);}} />
            <p className="mt-1 text-xs text-gray-500">{cashSale?'Select an existing ledger, or leave blank for a walk-in customer.':'Search and select an existing ledger from Finance Masters.'}</p>
          </div>}
          {kind==='bill'&&<div className="text-sm">
            {addingSupplier ? <>
              <label className="block">New supplier name
                <input className={input} maxLength={200} value={supplierName}
                  onChange={e=>setSupplierName(e.target.value)}
                  onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void saveSupplier();}}} />
              </label>
              <div className="mt-2 flex gap-2">
                <button type="button" className={button} disabled={!supplierName.trim()||busy} onClick={()=>void saveSupplier()}>Save supplier</button>
                <button type="button" className={button} onClick={()=>{setAddingSupplier(false);setSupplierName('');}}>Cancel</button>
              </div>
            </> : <button type="button" className={button} onClick={()=>setAddingSupplier(true)}>Add supplier</button>}
          </div>}
          {paidPurchase&&!!boot.purchaseMethods?.length&&<label className="text-sm">Payment method
            <select className={input} required value={purchaseMethod} onChange={e=>setPurchaseMethod(e.target.value)}>
              <option value="">Select payment method</option>
              {boot.purchaseMethods.map(method=><option key={method.value} value={method.value}>{method.label}</option>)}
            </select>
          </label>}
          {(cashSale||paidPurchase)&&<label className="text-sm">{paidPurchase?'Pay from':'Deposit into'} cash / bank / mobile-money account
            <select className={input} required value={paidPurchase?purchaseCashAccount:saleCashAccount}
              onChange={e=>(paidPurchase?setPurchaseCashAccount:setSaleCashAccount)(e.target.value)}>
              <option value="">Select account</option>
              {cash.map(a=><option key={a.code} value={a.code}>{a.code} - {a.name}</option>)}
            </select>
          </label>}
          {['expense','bill'].includes(kind)&&<label className="text-sm">Attribute expense to customer (optional)<select className={input} value={fields.customer??''} onChange={e=>update('customer',e.target.value)}><option value="">Company / unassigned</option>{boot.parties.filter(p=>p.kind==='customer').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
          {['receipt','payment','expense'].includes(kind)&&accountSelect('Cash / bank / mobile-money account','cashAccount',cash)}
          {['receipt','payment','transfer'].includes(kind)&&label('Amount','amount','number')}
          {kind==='transfer'&&<>{accountSelect('From account','fromAccount',cash)}{accountSelect('To account','toAccount',cash)}</>}
          {kind==='reverse'&&<label className="text-sm">Original document<select className={input} required value={fields.document} onChange={e=>update('document',e.target.value)}><option value="">Select document from selected date range</option>{report?.documents.filter(d=>!d.reversed&&d.kind!=='reverse').map(d=><option key={d.id} value={d.id}>{d.number} · {d.kind}</option>)}</select></label>}
          {!cashSale&&!paidPurchase&&<label className="text-sm">Cash-flow category<select className={input} value={fields.cashClass} onChange={e=>update('cashClass',e.target.value)}>{['operating','investing','financing'].map(c=><option key={c}>{c}</option>)}</select></label>}{label(kind==='reverse'?'Reversal reason':paidPurchase?(purchaseMethod==='cheque'?'Cheque number or notes':'Payment reference or notes'):'Notes','notes','text',kind==='reverse')}
        </div>
        {kind==='bill'&&<p className="text-sm text-gray-600">
          Select a raw material or enter an item or service manually. Choose the ledger for each line. Record physical receipts through Raw Materials Stock IN.
        </p>}
        {kind==='bill'&&rawError&&<p role="alert" className="text-sm text-red-700">
          {rawError} <button type="button" className="underline" onClick={()=>void reloadRaw()}>Retry loading raw materials</button>
        </p>}
        {kind==='invoice'&&finishedError&&<p role="alert" className="text-sm text-red-700">
          {finishedError} <button type="button" className="underline" onClick={()=>void reloadFinished()}>Retry loading stock</button>
        </p>}
        {['invoice','bill','expense'].includes(kind)&&<div className="space-y-3">{items.map((i,index)=><Card key={index}><div className="grid gap-3 sm:grid-cols-3">{kind==='invoice'&&<label className="text-sm">Stock item
          <select className={input} required aria-busy={finishedLoading}
            value={saleStock.some(({ product })=>product.id===i.item)?i.item:''}
            onChange={e=>{
              const product=saleStock.find(row=>row.product.id===e.target.value)?.product;
              setItems(rows=>rows.map((row,x)=>x===index
                ? {...row,item:product?.id??'',description:product?finishedGoodLabel(product):'',unit:product?.unit??''}
                : row));
            }}>
            <option value="">{finishedLoading?'Loading stock items...':finishedError?'Stock could not be loaded':saleStock.length?'Select an in-stock item':'No finished goods with stock on hand'}</option>
            {saleStock.map(({product,onHand})=><option key={product.id} value={product.id}>
              {finishedGoodLabel(product)} ({onHand} {product.unit} on hand)
            </option>)}
          </select>
        </label>}
        {kind==='bill'&&<label className="text-sm">Raw material
          <select className={input} aria-busy={rawLoading} value={i.item}
            onChange={e=>{
              const material=rawPurchaseChoices.find(row=>'raw:'+row.id===e.target.value);
              setItems(rows=>rows.map((row,x)=>x===index
                ? {...row,item:material?'raw:'+material.id:'',description:material?.name??'',unit:material?.unit??'',account:material?'':'6100'}
                : row));
            }}>
            <option value="">Enter item or service manually</option>
            {i.item&&!rawPurchaseChoices.some(material=>'raw:'+material.id===i.item)&&
              <option value={i.item} disabled>{rawLoading?'Loading raw materials...':'Selected raw material unavailable'}</option>}
            {rawPurchaseChoices.map(material=><option key={material.id} value={'raw:'+material.id}>
              {material.name} ({RAW_CATEGORY_LABEL[material.category]}, {material.unit})
            </option>)}
          </select>
          {rawLoading&&<span className="block text-xs text-gray-500">Loading raw materials...</span>}
        </label>}
        {[['Item ID','item'],['Description','description'],['Quantity','quantity'],['Unit','unit'],['Price (net of tax)','price'],['Tax amount','tax']].filter(([,k])=>kind==='expense'||k!=='item').map(([n,k])=><label className="text-sm" key={k}>{kind==='bill'&&k==='description'?'Item or service':n}<NumberInput className={input} required={!['item','unit'].includes(k)} readOnly={k==='unit'&&(kind==='invoice'||(kind==='bill'&&!!i.item))} type={['quantity','price','tax'].includes(k)?'number':'text'} step="any" min="0" value={i[k as keyof Item]} onChange={e=>setItems(items.map((r,x)=>x===index?{...r,[k]:e.target.value}:r))} /></label>)}{kind!=='invoice'&&<label className="text-sm">Expense / asset category<select required className={input} value={i.account} onChange={e=>setItems(items.map((r,x)=>x===index?{...r,account:e.target.value}:r))}><option value="">Select ledger</option>{expenseAccounts.map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></label>}</div><button type="button" className={button+' mt-3'} disabled={items.length===1} onClick={()=>setItems(items.filter((_,x)=>x!==index))}>Remove line</button></Card>)}<button type="button" className={button} onClick={()=>setItems([...items,emptyItem()])}>Add item line</button></div>}
        {((kind==='payment'&&paymentParty?.kind==='supplier')||(kind==='receipt'&&(!hasReceiptModes||againstReceipt)))&&<div className="space-y-3">
          <h3 className="font-semibold">{againstReceipt?'Outstanding customer invoices':'Allocate payment to bills / items'}</h3>
          {againstReceipt ? <>
            {!receiptLookupKey&&<p className="text-xs text-gray-500">Select a customer, voucher date and currency to see open invoices.</p>}
            {receiptLookupKey&&!receiptInvoices&&<p role="status" className="text-xs text-gray-500">Loading outstanding invoices...</p>}
            {receiptInvoices?.error&&<p role="alert" className="text-sm text-red-700">{receiptInvoices.error}{' '}
              <button type="button" className="underline" onClick={()=>setReceiptLookupRevision(n=>n+1)}>Retry</button>
            </p>}
            {!!receiptInvoices?.invoices.length&&<section aria-label="Customer purchase history" className="rounded-lg border p-3">
              <h4 className="font-semibold">Purchase history for {partyChoices.find(p=>String(p.id)===voucherParty)?.name}</h4>
              <p className="text-xs text-gray-500">Invoices dated through {receiptDate} with current payment balances. Allocations use {voucherCurrency} invoices.</p>
              {Array.from(new Set(receiptInvoices.invoices.map(invoice=>invoice.currency))).map(currency=>{
                const invoices=receiptInvoices.invoices.filter(invoice=>invoice.currency===currency);
                const outstanding=invoices.reduce((sum,invoice)=>sum+Number(invoice.outstanding),0);
                return <p key={currency} className="mt-2 text-sm"><strong>{currency} {money(outstanding)} outstanding</strong> across {invoices.length} invoice{invoices.length===1?'':'s'}</p>;
              })}
              <details open className="mt-2">
                <summary className="cursor-pointer text-sm font-medium">View all invoices and balances</summary>
                <Table columns={['invoice','date','items','payment type','currency','invoice total','paid','outstanding']} rows={receiptInvoices.invoices.map(invoice=>({
                  invoice:invoice.number,date:invoice.date,items:invoice.items.map(item=>item.description).join(', '),currency:invoice.currency,
                  'payment type':invoice.paymentType==='cash'?'Cash':invoice.paymentType==='credit'?'Credit':'Unrecorded',
                  'invoice total':invoice.total,paid:invoice.paid,outstanding:invoice.outstanding,
                }))} />
              </details>
            </section>}
            {receiptInvoices&&!receiptInvoices.error&&!allocatableInvoices.length&&<p className="text-xs text-gray-500">No outstanding invoices for this customer, currency and receipt date.</p>}
          </> : <p className="text-xs text-gray-500">Unallocated amounts remain visible as advances. The bill selector uses documents in the selected report range.</p>}
          {allocations.map((a,index)=>{
            const bills=againstReceipt ? allocatableInvoices : report?.documents.filter(d=>
              d.kind===(kind==='receipt'?'invoice':'bill')&&String(d.party)===fields.party&&!d.reversed&&Number(d.outstanding)>0)??[];
            const selected=bills.find(d=>String(d.id)===a.bill);
            return <div className="grid gap-3 sm:grid-cols-4" key={index}>
              <label className="text-sm">{againstReceipt?'Outstanding invoice':'Bill / invoice'}
                <select className={input} required value={selected?a.bill:''}
                  onChange={e=>setAllocations(rows=>rows.map((r,x)=>x===index?{...r,bill:e.target.value,itemLine:''}:r))}>
                  <option value="">Select {againstReceipt?'invoice':'bill'}</option>
                  {bills.map(d=><option key={d.id} value={d.id}>{d.number} ({formatDisplayDate(d.date)}) - {d.currency} {d.outstanding} outstanding</option>)}
                </select>
              </label>
              <label className="text-sm">Specific item (optional)
                <select className={input} value={a.itemLine}
                  onChange={e=>setAllocations(rows=>rows.map((r,x)=>x===index?{...r,itemLine:e.target.value}:r))}>
                  <option value="">Whole invoice / bill</option>
                  {selected?.items.map(i=><option key={i.id} value={i.id}>{i.description}</option>)}
                </select>
              </label>
              <label className="text-sm">Allocated amount
                <NumberInput className={input} step="0.01" min="0.01" required value={a.amount}
                  onChange={e=>setAllocations(rows=>rows.map((r,x)=>x===index?{...r,amount:e.target.value}:r))} />
              </label>
              <button type="button" className={button} onClick={()=>setAllocations(rows=>rows.filter((_,x)=>x!==index))}>Remove allocation</button>
            </div>;
          })}
          <button className={button} type="button" disabled={againstReceipt&&!allocatableInvoices.length}
            onClick={()=>setAllocations(rows=>[...rows,{bill:'',itemLine:'',amount:''}])}>
            {againstReceipt?'Add invoice allocation':'Add allocation'}
          </button>
        </div>}
        {['opening','journal'].includes(kind)&&<div className="space-y-3"><p className="text-sm">{kind==='opening'?'Enter balanced opening values on the accounting cutover date.':'Enter balanced debit and credit lines in reporting currency. Assign a customer on income/expense lines when applicable.'} Inventory uses the valuation workflow. Receivable/payable control lines require the correct party.</p>{openLines.map((l,index)=><div key={index} className="grid gap-3 sm:grid-cols-4"><label className="text-sm">Account<select className={input} value={l.account} onChange={e=>setOpenLines(openLines.map((r,x)=>x===index?{...r,account:e.target.value}:r))}>{boot.accounts.filter(a=>(kind==='journal'||['asset','liability','equity'].includes(a.kind))&&a.code!=='1400').map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></label>{['debit','credit'].map(k=><label className="text-sm" key={k}>{k}<NumberInput step="0.01" min="0" className={input} value={l[k as 'debit'|'credit']} onChange={e=>setOpenLines(openLines.map((r,x)=>x===index?{...r,[k]:e.target.value}:r))}/></label>)}<label className="text-sm">Party<select className={input} value={l.party} onChange={e=>setOpenLines(openLines.map((r,x)=>x===index?{...r,party:e.target.value}:r))}><option value="">No party</option>{boot.parties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>)}<button className={button} type="button" onClick={()=>setOpenLines([...openLines,{account:'3100',debit:'',credit:'',party:''}])}>{kind==='journal'?'Add journal line':'Add opening line'}</button></div>}
        <button className={button+' bg-navy text-white'} disabled={kind==='bill'&&addingSupplier}>{busy?'Posting…':'Post voucher'}</button></fieldset>{command&&<p className="text-xs text-gray-500">A stable request ID is retained for safe retry. If details were changed after a successful but interrupted response, start a new transaction.</p>}</form></Card>
        {report&&<Card><h2 className="mb-3 font-semibold">Posted documents</h2><Table rows={report.documents} columns={['number','date','kind','salePayment','purchaseMethod','receiptMode','partyName','currency','total','outstanding','unallocated','reversed','notes']}/>{report.documents.filter(d=>Array.isArray(d.allocations)&&d.allocations.length>0).map(d=><details key={d.id} className="mt-3"><summary>{d.number} · payment allocations and purchased items</summary><pre className="overflow-auto p-3 text-xs">{JSON.stringify(d.allocations,null,2)}</pre></details>)}</Card>}
      </>}
      {tab==='Purchase Bills'&&<Card><h2 className="font-semibold">Supplier bill from saved purchase</h2><p className="mt-2 text-sm">Prices and items come from the saved PO. Choose the actual supplier account, invoice number, date and billed quantities. Partial bills are supported; previously billed quantities cannot be billed again. This action does not receive stock again. Source matching uses net PO prices plus the explicitly entered recoverable supplier tax amounts.</p><form className="mt-4 space-y-4" onSubmit={e=>{e.preventDefault();const id=command||crypto.randomUUID();setCommand(id);void run(async()=>{await api.post('/accounting/purchase-bills/',{commandId:id,purchaseOrder:Number(selectedPurchase),number:fields.number,date:fields.date,party:Number(fields.party),fx:effectiveFx,quantities:billQty,taxes:billTaxes});setCommand('');setSelectedPurchase('');setBillQty({});},'Supplier bill posted from saved purchase items.');}}><fieldset disabled={busy||!boot.canWrite} className="space-y-4"><div className="grid gap-4 sm:grid-cols-3"><label className="text-sm">Saved purchase<select required className={input} value={selectedPurchase} onChange={e=>{const p=purchases.find(p=>String(p.id)===e.target.value);setSelectedPurchase(e.target.value);setBillTaxes({});setCommand('');setBillQty(Object.fromEntries(p?.lines.map(l=>[String(l.id),l.remaining])??[]));setFields(fields=>({...fields,fx:p?.currency===boot.book?.currency?'1':''}));}}><option value="">Select PO</option>{purchases.map(p=><option key={p.id} value={p.id}>{p.number} · {p.supplier} · {p.currency}</option>)}</select></label><label className="text-sm">Supplier account<select required className={input} value={fields.party} onChange={e=>update('party',e.target.value)}><option value="">Select supplier</option>{boot.parties.filter(p=>p.kind==='supplier').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{label('Supplier invoice number','number')}{label('Invoice date','date','date')}{label('Exchange rate to reporting currency','fx','number')}</div>{purchases.find(p=>String(p.id)===selectedPurchase)?.lines.map(l=><div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2" key={l.id}><p className="text-sm">{l.description} · {l.price}/{l.unit} · Unbilled {l.remaining} {l.unit}</p><label className="text-sm">Quantity billed<NumberInput className={input} required min="0" max={l.remaining} step="0.000001" value={billQty[String(l.id)]??'0'} onChange={e=>setBillQty({...billQty,[String(l.id)]:e.target.value})}/></label></div>)}<button className={button}>Post supplier bill</button></fieldset></form></Card>}
      {tab==='Ledgers'&&<Card><div className="mb-4 grid gap-4 sm:grid-cols-2"><label className="text-sm">Customer / supplier<select className={input} value={party} onChange={e=>{setParty(e.target.value);setLedgerAccount('');}}><option value="">Select a party</option>{boot.parties.map(p=><option key={p.id} value={p.id}>{p.name} · {p.kind}</option>)}</select></label><label className="text-sm">Or account<select className={input} value={ledgerAccount} onChange={e=>{setLedgerAccount(e.target.value);setParty('');}}><option value="">Select an account</option>{boot.accounts.map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></label></div>{report ? <>
        {(party || ledgerAccount) && <dl className="mb-4 grid gap-3 sm:grid-cols-2">
          {[
            { label: 'Opening balance', value: report.ledgerOpening, date: 'Before ' + formatDisplayDate(start) },
            { label: 'Closing balance', value: report.ledgerClosing, date: 'Through ' + formatDisplayDate(end) },
          ].map(({ label, value, date }) => <div key={label} className="finance-metric">
            <dt>{label}</dt>
            <dd className="font-semibold tabular-nums">{value == null ? 'Unavailable' : money(Math.abs(Number(value))) + ' ' + report.currency + (Number(value) < 0 ? ' Cr' : Number(value) > 0 ? ' Dr' : '')}</dd>
            <dd className="text-xs text-gray-500">{formatDisplayDate(date)}</dd>
          </div>)}
        </dl>}
        <Table rows={report.ledger}/><button className={button+' mt-3'} onClick={()=>exportCsv('ledger',report.ledger)}>Export ledger CSV</button><h3 className="mt-5 font-semibold">Party balances</h3><Table rows={report.partyBalances}/>{party && <PartyLedgerDetails report={report} party={party} />}</> : !error && <p role="status" className="text-sm text-gray-500">Loading ledger…</p>}</Card>}
      {tab==='Reports'&&report&&!['Statistics','Group Summary','Funds Flow','Funds Flow Summary'].includes(reportType)&&<Card><div className="mb-4 flex flex-wrap items-end gap-3"><label className="text-sm">Report<select className={input} value={reportType} onChange={e=>openReportWithin(e.target.value)}>{['Profit & Loss','Receipts and Payments','Funds Flow','Funds Flow Summary','Statistics','Group Summary','Party Group Summary','Cost Category Summary','Cash Flow','Balance Sheet','Trial Balance','Customer Ledger','Supplier Ledger','Sales Report','Purchase Report','Expense Report','Cash & Bank','Inventory Valuation'].map(r=><option key={r}>{r}</option>)}</select></label>{reportType!=='Profit & Loss'&&<button className={button} onClick={()=>exportCsv(reportType,reportRows)}>Export report CSV</button>}</div>{reportType==='Profit & Loss'&&<FinanceProfitLoss companies={companies} onSwitchCompany={id=>switchCompany(id,true)} onPeriod={(a,b)=>{setStart(a);setEnd(b);}} onCompany={()=>setTab("Companies")} onExit={closeReport} onDelete={boot.canWrite && !busy ? deleteVoucher : undefined} documents={report.documents} start={start} end={end} refreshToken={report}/>}{reportType==='Balance Sheet'&&<FinanceGoldBalance company={boot.book.company} date={end} currency={boot.book.currency} start={start} accounts={report.balanceSheet.accounts} groups={report.groupSummary??[]} trial={report.trialBalance} retained={report.balanceSheet.retainedEarnings} onPeriod={(a,b)=>{setStart(a);setEnd(b);}} onCompany={()=>setTab("Companies")} onExit={closeReport} onProfit={()=>setReportType("Profit & Loss")} onLedger={code=>{setLedgerAccount(code);setParty('');setTab('Ledgers');}}/>}{['Group Summary','Party Group Summary'].includes(reportType)&&<p className="mb-3 text-sm text-gray-500">Parent groups include descendants; do not add parent and child totals together. Group Summary covers general ledgers; Party Group Summary covers customer/supplier subledgers separately. Debit balances are positive and credit balances negative.</p>}{reportType==='Cash Flow'?<CashFlowView report={report} start={start} end={end}/>:!['Profit & Loss','Balance Sheet','Receipts and Payments'].includes(reportType)&&<Table rows={reportRows}/>}{['Customer Ledger','Supplier Ledger'].includes(reportType)&&<p className="mt-3 text-sm">Open Ledgers to inspect a party’s dated sales/purchases, payments and running balance.</p>}</Card>}
      {tab==='Inventory'&&<Card><h2 className="font-semibold">Inventory valuation</h2><p className="mt-2 text-sm">Record reconciled opening values or approved valuation corrections. Operational receipts/issues arrive through Posting Queue and do not change physical quantities a second time. Select the stock item; its exact ID and unit are filled automatically. No quantity conversion is performed. Backdated costs are blocked after later movements.</p><form className="mt-4 space-y-4" onSubmit={e=>{e.preventDefault();const id=command||crypto.randomUUID();setCommand(id);void run(async()=>{await api.post('/accounting/commands/',{...fields,kind,commandId:id,currency:boot.book!.currency,fx:'1'});setCommand('');},'Inventory value and accounting updated.');}}><fieldset disabled={!boot.canWrite||busy} className="space-y-4"><label className="text-sm">Valuation action<select className={input} value={['stock-receipt','stock-issue'].includes(kind)?kind:''} required onChange={e=>{changeKind(e.target.value);update('contra',e.target.value==='stock-receipt'?'3100':'5100');}}><option value="">Select action</option><option value="stock-receipt">Opening / valued receipt</option><option value="stock-issue">Valued issue</option></select></label><div className="grid gap-4 sm:grid-cols-3">{label('Document number','number')}{label('Date','date','date')}<FinanceValuationItem value={fields.item} inputClass={input} onChange={(item,unit)=>{setFields(p=>({...p,item,unit}));setCommand('');}}/>{label('Quantity','quantity','number')}{kind==='stock-receipt'&&label('Total receipt value','value','number')}{accountSelect('Contra account','contra',boot.accounts.filter(a=>(kind==='stock-receipt'?['3100','2300','1600']:['5100','1600','6100']).includes(a.code.split(':').at(-1)??a.code)))}</div><button className={button}>Post valuation</button></fieldset></form>{report&&<Table rows={report.inventory}/>}</Card>}
      {tab==='Posting Queue'&&<Card>
        <h2 className="font-semibold">Operational records awaiting accounting</h2>
        <p className="mt-2 text-sm">Use the source invoice or other approved cost record when supplying a receipt value. Posting the value updates the accounts for the existing movement.</p>
        {!queue.length&&<p className="mt-4">No queued events.</p>}
        {queue.map(q=>{
          const p=q.payload;
          const v=queueInputs[q.source]??{value:'',fx:'',party:''};
          const item=String(p.item??'');
          const stockName=item.startsWith('raw:') ? rawMaterials.find(m=>m.id===item.slice(4))?.name
            : finishedProducts.find(m=>m.id===item.slice(9))?.itemDetails;
          const currency=String(p.currency||boot.book!.currency);
          const needsCost=p.kind==='stock-receipt'&&(p.value==null||p.value==='');
          const foreign=currency!==boot.book!.currency;
          const managedQueueFx=usesUsdMaster(currency,boot.book!.currency)&&!(Number(p.fx)>0);
          const queueFx=managedQueueFx ? masterExchangeRate(masterRates,currency,boot.book!.currency,String(p.date ?? '')) : v.fx||String(p.fx??'');
          const needsCustomer=p.kind==='invoice'&&!p.party;
          const changeInput=(key:'value'|'fx'|'party',value:string)=>
            setQueueInputs(current=>({...current,[q.source]:{...v,[key]:value}}));
          return <div className="mt-4 space-y-3 rounded-lg border p-4" key={q.source}>
            <h3 className="font-semibold">{stockName||item||String(p.number??q.source)}</h3>
            <p className="text-sm text-gray-600">{[formatDisplayDate(String(p.date ?? '')),p.quantity,p.unit].filter(Boolean).join(' ')}</p>
            {needsCost&&<p className="text-sm text-gray-600">Enter the approved total cost for all {String(p.quantity)} {String(p.unit)} in {currency}. Use digits only.</p>}{(queueErrors[q.source]||q.error)&&<p role="alert" className="text-sm text-red-700">{queueErrors[q.source]||q.error}</p>}
            {!!p.receiptCostSource&&<p className="text-sm text-gray-700">Recorded receipt cost: <strong>{currency} {money(String(p.value))}</strong> · {String(p.receiptCostSource)}</p>}
            <details className="text-xs"><summary>Source details</summary><p>{q.source}</p><pre className="overflow-auto">{JSON.stringify(p,null,2)}</pre></details>
            <div className="grid gap-3 sm:grid-cols-3">
              {needsCost&&<label className="text-sm">Total receipt cost ({currency})
                <NumberInput className={input} min="0.01" step="0.01" value={v.value} onChange={e=>changeInput('value',e.target.value)} />
              </label>}
              {foreign&&<label className="text-sm">Exchange rate ({boot.book!.currency} per {currency})
                <NumberInput className={input} step="any" readOnly={managedQueueFx} placeholder={managedQueueFx?'Set USD rate in Masters':undefined} value={queueFx} onChange={e=>changeInput('fx',e.target.value)} />
              </label>}
              {needsCustomer&&<label className="text-sm">Customer ledger
                <select className={input} value={v.party} onChange={e=>changeInput('party',e.target.value)}>
                  <option value="">Select customer</option>
                  {boot.parties.filter(p=>p.kind==='customer').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>}
            </div>
            <button className={button} disabled={busy||!boot.canWrite||(needsCost&&!(Number(v.value)>0))||(foreign&&!(Number(queueFx)>0))||(needsCustomer&&!v.party)}
              onClick={()=>{setQueueErrors(current=>({...current,[q.source]:''}));void run(async()=>{try{await api.post('/accounting/posting-queue/',{source:q.source,...v,fx:queueFx,party:v.party?Number(v.party):undefined});}catch(cause){setQueueErrors(current=>({...current,[q.source]:msg(cause)}));throw cause;}},'Source posted to accounting.');}}>Retry posting</button>
          </div>;
        })}
      </Card>}
      {tab==='Setup'&&<div className="space-y-4"><Card><h2 className="font-semibold">Accounting masters</h2><p className="mt-2 text-sm text-gray-500">Manage groups, ledgers, cost categories, currencies and voucher types in Masters.</p><button className={button+' mt-3'} onClick={()=>setTab('Masters')}>Open accounting masters</button></Card>
        <Card><h2 className="font-semibold">Close accounting period</h2><p className="mt-2 text-sm">Closing blocks all posting through the selected date. Only Admin can advance this lock.</p><form className="mt-3 flex items-end gap-3" onSubmit={e=>{e.preventDefault();void run(()=>api.post('/accounting/close-period/',{date:fields.date}),'Period closed.');}}>{label('Close through','date','date')}<button className={button} disabled={busy||!boot.canConfigure}>Close period</button></form></Card></div>}
    </>}
    <footer className="prime-statusbar"><button onClick={requestBack}>Esc: Back</button>{tab==='Transactions'&&<button disabled={busy||!boot?.canWrite} onClick={()=>document.querySelector<HTMLFormElement>('.gold-voucher-sheet form')?.requestSubmit()}>A: Accept · Ctrl+A</button>}<span>{boot?.book?.company} · {boot?.book?.currency}</span><button onClick={()=>setTab('Setup')}>F11: Features</button><button onClick={()=>tab==='Transactions'?window.dispatchEvent(new CustomEvent('navapack-voucher-action',{detail:'configure'})):setTab('Setup')}>F12: Configure</button></footer>
  </div>;
  return tab==='Transactions'?createPortal(workspace,document.body):workspace;
}



