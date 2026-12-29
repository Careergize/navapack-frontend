import { PrimeDialog } from './PrimeDialog';
import { VoucherDispatchDialog, VoucherReceiptDialog, VoucherPartyDialog } from './VoucherDispatchDialog';
import { TradeBillwiseDialog } from './TradeBillwiseDialog';
import { advancePrimeField, retreatPrimeField } from '@erp/lib/primeEntryNavigation';
import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import type { ExchangeRate } from '@erp/types';
import { masterExchangeRate, usesUsdMaster } from '@erp/lib/exchangeRates';
import { DateInput, FormInput } from '../../components/DateInput';
import { createContext, useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@erp/lib/api';
import { SearchSelect, type SearchOption } from '@erp/components/ui/SearchSelect';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import type { DayBookVoucher } from './PrimeDayBook';
import { VoucherDetailsEditor, type VoucherDetails } from './VoucherDetailsEditor';
import type { DayBookDraft } from './DayBookDraft';
import { VoucherConfiguration, readVoucherSettings, saveVoucherSettings } from './VoucherConfiguration';
type Account={code:string;name:string;kind:string;cash:boolean;control:boolean;balance:string};
type Party={id:number;name:string;kind:string;balance:string;address?:string;country?:string;state?:string;mailingName?:string;taxRegistration?:string;billWise?:boolean};
type Product={id:number;name:string;unit:string;quantity:string;serialised:boolean;batchRequired:boolean};
type VoucherType={id:number;name:string;base_kind:string;numbering:string;prefix:string;next_number:number;padding:number};
type Item={ledger:string;product:string;description:string;quantity:string;rate:string;discount:string;taxRate:string;godown:string;destination:string;batch:string;serial:string;expiry:string;stockReference:string;originalLine?:number;originalQuantity?:string;originalNet?:string;originalTax?:string;movementKind:string};
type Original={id:number;number:string;date:string;currency:string;fx:string;items:{id:number;description:string;quantity:string;price:string;unit:string;net:string;tax:string}[]};
type Options={company:string;currency:string;startDate:string;kinds:Record<string,string>;accounts:Account[];parties:Party[];products:Product[];types:VoucherType[];godowns:{id:number;name:string}[];centres:{id:number;name:string}[];openInvoices:{id:number;number:string;party:number;currency:string;outstanding:string}[];openBills?:{id:number;number:string;party:number;currency:string;outstanding:string}[];originals:Original[];stockReferences:{id:number;number:string;kind:string;product:number;quantity:string;godown:number;batch:string;serial:string}[]};
const names:Record<string,string>={transfer:'Contra',payment:'Payment',receipt:'Receipt',journal:'Journal',invoice:'Sales',bill:'Purchase','credit-note':'Credit Note','debit-note':'Debit Note','stock-journal':'Stock Journal',physical:'Physical Stock',delivery:'Delivery Note','receipt-note':'Receipt Note','sale-order':'Sales Order','purchase-order':'Purchase Order'};
const freshItem=():Item=>({ledger:'',product:'',description:'',quantity:'1',rate:'',discount:'0',taxRate:'0',godown:'',destination:'',batch:'',serial:'',expiry:'',stockReference:'',movementKind:'journal-in'});
const money=(n:number|string)=>Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
const VoucherMasterContext=createContext<(()=>void)|undefined>(undefined);
const VoucherExitContext=createContext<(()=>void)|undefined>(undefined);
function Picker({label,value,options,onSelect,onEmptyEnter,autoAdvance=true}:{label:string;value:string;options:SearchOption[];onSelect:(id:string)=>void;onEmptyEnter?:()=>void;autoAdvance?:boolean}) {
  const onCreate=useContext(VoucherMasterContext);
  const onExit=useContext(VoucherExitContext);
  const [query,setQuery]=useState('');const selected=options.find(o=>o.id===value);
  return <SearchSelect panelMode="accounting" onCreate={onCreate} onEmptyEnter={onEmptyEnter} onBack={()=>{const current=document.activeElement;if(current instanceof HTMLElement&&!retreatPrimeField(current))onExit?.();}} onAdvance={autoAdvance?()=>{const current=document.activeElement;if(current instanceof HTMLElement)advancePrimeField(current);}:undefined} label={label} value={selected?.name??query} options={options} onChange={text=>{setQuery(text);onSelect('');}} onSelect={option=>{setQuery('');onSelect(option.id);}}/>;
}
export function FinanceVoucherEntry({company,kind,onKindChange,onSaved,onBusy,onMasters,onTypes,onRelated,onClose,canWrite,parentBusy,masterRevision=0,duplicate,resume,correcting=false}:{correcting?:boolean;duplicate?:DayBookVoucher;resume?:DayBookDraft;masterRevision?:number;company:number;kind:string;onKindChange:(kind:string)=>void;onSaved:()=>Promise<void>;onBusy:(busy:boolean)=>void;onMasters:()=>void;onTypes:()=>void;onRelated:()=>void;onClose:()=>void;canWrite:boolean;parentBusy:boolean}) {
  const [masterRates] = useSharedEntry<ExchangeRate[]>('exchange-rates', []);
  const [settings,setSettings]=useState(()=>readVoucherSettings(company));
  const [cashWarning,setCashWarning]=useState(''),[correctionReason,setCorrectionReason]=useState('');
  const approvedWarning=useRef(false);
  const [options,setOptions]=useState<Options|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const [date,setDate]=useState(()=>resume?.date||duplicate?.date||new Date().toLocaleDateString('en-CA')),[autoNumber,setAutoNumber]=useState(true),[number,setNumber]=useState(''),[typeId,setTypeId]=useState(''),[mode,setMode]=useState(['invoice','bill'].includes(kind)&&settings.itemInvoice?'item':'accounting'),[doubleEntry,setDoubleEntry]=useState(false),[more,setMore]=useState(settings.extraFields),[billwiseOpen,setBillwiseOpen]=useState(false);
  const [items,setItems]=useState<Item[]>([freshItem()]),[journal,setJournal]=useState([{target:'',debit:'',credit:''},{target:'',debit:'',credit:''}]);
  const [panel,setPanel]=useState<'types'|'mode'|'details'|'related'|'stock-query'|'configure'|'status'|null>(null);
  const [stockQuery,setStockQuery]=useState(''),[dispatchOpen,setDispatchOpen]=useState(false),[partyOpen,setPartyOpen]=useState(false);
  const [tradeBillwiseOpen,setTradeBillwiseOpen]=useState(false);
  const [confirmation,setConfirmation]=useState<'quit'|'accept'|null>(null);
  const [status,setStatus]=useState<'regular'|'optional'|'post-dated'>(resume?.status==='post-dated'?'post-dated':resume?'optional':'regular');
  const [draftId,setDraftId]=useState<number|undefined>(resume?.id);
  const [typeQuery,setTypeQuery]=useState(''),[details,setDetails]=useState<VoucherDetails>({});
  const [f,setF]=useState<Record<string,string>>({party:'',target:'',ledger:'',cashAccount:'',amount:'',currency:'',fx:'1',salePayment:'credit',purchasePayment:'credit',purchaseMethod:'cash',taxMode:'none',taxLedger:'',taxLedger2:'',narration:'',receiptMode:'on-account',document:'',godown:'',destination:''});
  const [allocations,setAllocations]=useState<Record<string,string>>({}),[command,setCommand]=useState(()=>crypto.randomUUID());
  const form=useRef<HTMLFormElement>(null),loadSequence=useRef(0),duplicateApplied=useRef(false),previousKind=useRef(kind);
  const invoice=['invoice','bill'].includes(kind),note=['credit-note','debit-note'].includes(kind),cashVoucher=['payment','receipt'].includes(kind),stock=['stock-journal','physical','delivery','receipt-note'].includes(kind),order=['sale-order','purchase-order'].includes(kind);
  const custom=options?.types.find(t=>String(t.id)===typeId&&t.base_kind===kind);
  const change=(key:string,value:string)=>setF(f=>({...f,[key]:value,...(key==='currency'?{fx:value===options?.currency?'1':''}:{})}));
  const update=(index:number,key:keyof Item,value:string)=>setItems(rows=>rows.map((row,i)=>i===index?{...row,[key]:value}:row));
  const focusField=(label:string)=>requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-label="'+label+'"]')?.focus());
  const finishLines=()=>{
    setItems(rows=>rows.length>1&&!rows[rows.length-1].ledger&&!rows[rows.length-1].product?rows.slice(0,-1):rows);
    setJournal(rows=>rows.length>2&&!rows[rows.length-1].target?rows.slice(0,-1):rows);
    const party=options?.parties.find(p=>String(p.id)===f.party);
    if(invoice&&party?.billWise&&settings.showBillwise&&(kind==='invoice'?f.salePayment:f.purchasePayment)==='credit')setTradeBillwiseOpen(true);
    else focusField('Narration');
  };
  const nextVoucherLine=(type:'item'|'journal',index:number)=>{
    if(type==='item'){
      if(index===items.length-1)setItems(rows=>[...rows,freshItem()]);
      focusField((invoice&&mode==='accounting'?'Particulars ':'Stock item ')+(index+2));
    }else{
      if(index===journal.length-1)setJournal(rows=>[...rows,{target:'',debit:'',credit:''}]);
      focusField('Journal ledger '+(index+2));
    }
  };
  const voucherKeyDown=(event:React.KeyboardEvent<HTMLFormElement>)=>{
    if((event.key==='ArrowUp'||event.key==='Escape')&&event.target instanceof HTMLElement&&!event.target.closest('dialog')&&!event.target.matches('select,button')&&(event.key==='Escape'||!event.target.matches('textarea'))){
      if(retreatPrimeField(event.target)){event.preventDefault();event.stopPropagation();}
      else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setConfirmation('quit');}
      return;
    }
    if(event.key==='Enter'&&event.target instanceof HTMLTextAreaElement&&!event.shiftKey&&event.target.getAttribute('aria-label')==='Narration'){
      event.preventDefault();setConfirmation('accept');return;
    }
    if(event.key!=='Enter'||event.defaultPrevented||!(event.target instanceof HTMLElement)||event.target.closest('dialog')||event.target.matches('textarea,button'))return;
    const field=event.target;
    const end=field.dataset.voucherLineEnd;
    if(end!==undefined&&!field.dataset.voucherDetail&&(mode==='item'||stock)){
      const row=items[Number(end)],product=options?.products.find(p=>String(p.id)===row?.product);
      const detail=product?.batchRequired?'Batch '+(Number(end)+1):product?.serialised?'Serial '+(Number(end)+1):undefined;
      if(detail){event.preventDefault();focusField(detail);return;}
    }
    if(field.dataset.voucherDetailNext){event.preventDefault();focusField(field.dataset.voucherDetailNext);return;}
    if(end!==undefined){
      event.preventDefault();
      const index=Number(end),type=field.dataset.voucherLineType==='journal'?'journal':'item';
      if(type==='journal'&&journal[index]?.target&&(Number(journal[index].debit)>0||Number(journal[index].credit)>0)){nextVoucherLine(type,index);return;}
      if(type==='item'&&items[index]&&(invoice&&mode==='accounting'?items[index].ledger:items[index].product)&&(Number(items[index].rate)>0||kind==='physical')){nextVoucherLine(type,index);return;}
      return;
    }
    advancePrimeField(field);
  };

  const load=async()=>{const seq=++loadSequence.current;try{const r=await api.get<Options>('/accounting/voucher-entry/',{params:{date,kind,balanceDate:settings.balancesOnDate?date:new Date().toISOString().slice(0,10)}});if(seq!==loadSequence.current)return;setOptions(r.data);const find=(code:string)=>r.data.accounts.find(a=>a.code.split(':').at(-1)===code)?.code??'';setF(f=>({...f,ledger:f.ledger||find(kind==='invoice'?'4100':kind==='bill'&&mode==='item'?'2300':'6100'),cashAccount:f.cashAccount||'',taxLedger:f.taxLedger||find(kind==='invoice'?'2200':'1500'),currency:f.currency||r.data.currency}));}catch(e){if(seq===loadSequence.current)setError(financeErrorMessage(e));}};
  useEffect(()=>{if(previousKind.current!==kind){setDraftId(undefined);setStatus('regular');previousKind.current=kind;}setMode(invoice&&settings.itemInvoice?'item':'accounting');setItems([freshItem()]);setJournal([{target:'',debit:'',credit:''},{target:'',debit:'',credit:''}]);setF(f=>({...f,party:'',target:'',ledger:'',taxLedger:'',taxLedger2:'',document:'',narration:'',amount:'',effectiveDate:''}));setDetails({});setAllocations({});setNumber('');setError('');setNotice('');setCommand(crypto.randomUUID());},[kind]);
  useEffect(()=>{
    const action=(name:string)=>{
      if(name==='quit')setConfirmation('quit');
      if(name==='types'){setTypeQuery('');setPanel('types');}
      if(name==='mode'&&(invoice||cashVoucher))setPanel('mode');
      if(name==='details')setPanel('details');
      if(name==='related')setPanel('related');
      if(name==='configure')setPanel('configure');
      if(name==='optional'){setStatus(s=>s==='optional'?'regular':'optional');setPanel('status');}
      if(name==='post-dated'){setStatus(s=>s==='post-dated'?'regular':'post-dated');setPanel('status');}
    };
    const customEvent=(e:Event)=>action((e as CustomEvent<string>).detail);
    const key=(e:KeyboardEvent)=>{
      if(document.querySelector('dialog[open]'))return;
      if(e.key==='F10'||e.key==='F12'){e.preventDefault();e.stopImmediatePropagation();action(e.key==='F10'?'types':'configure');}
      else if(!(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)&&!e.ctrlKey&&!e.altKey){
        const names:Record<string,string>={H:'mode',I:'details',O:'related'};
        if(names[e.key.toUpperCase()]){e.preventDefault();action(names[e.key.toUpperCase()]);}
      }
    };
    window.addEventListener('navapack-voucher-action',customEvent);window.addEventListener('keydown',key,true);
    return()=>{window.removeEventListener('navapack-voucher-action',customEvent);window.removeEventListener('keydown',key,true);};
  },[invoice,cashVoucher]);
  useEffect(()=>{
    if(!resume)return;
    const s=resume.formState as unknown as {f:Record<string,string>;items:Item[];journal:{target:string;debit:string;credit:string}[];
      date:string;number:string;autoNumber:boolean;typeId:string;mode:string;doubleEntry:boolean;more:boolean;
      allocations:Record<string,string>;details:VoucherDetails};
    if(s.f)setF(s.f);if(Array.isArray(s.items))setItems(s.items);if(Array.isArray(s.journal))setJournal(s.journal);
    if(s.date)setDate(s.date);setNumber(s.number||'');setAutoNumber(s.autoNumber!==false);setTypeId(s.typeId||'');
    if(s.mode)setMode(s.mode);setDoubleEntry(!!s.doubleEntry);setMore(!!s.more);setAllocations(s.allocations||{});setDetails(s.details||{});
  },[resume]);
  useEffect(()=>{setSettings(readVoucherSettings(company));},[company]);
  const ready=!!options;
  useEffect(()=>{
    if(!ready||resume||duplicate)return;
    const label=kind==='payment'||kind==='receipt'?'Cash / bank account':
      kind==='transfer'?'To cash / bank':['invoice','bill','sale-order','purchase-order'].includes(kind)?'Party A/c name':
      kind==='journal'?'Journal ledger 1':'Stock item 1';
    const frame=requestAnimationFrame(()=>form.current?.querySelector<HTMLInputElement>('[aria-label="'+label+'"]')?.focus());
    return()=>cancelAnimationFrame(frame);
  },[ready,kind,resume,duplicate]);

  useEffect(()=>{if(!settings.skipDate)requestAnimationFrame(()=>form.current?.querySelector<HTMLInputElement>('[aria-label="Voucher date"]')?.focus());},[kind,settings.skipDate]);
  useEffect(()=>{void load();return()=>{loadSequence.current++;};},[company,kind,date,mode,masterRevision,settings.balancesOnDate]);
  useEffect(()=>{
    if(resume||!duplicate||!options||duplicateApplied.current||kind!==duplicate.kind)return;
    const lines=Array.isArray(duplicate.journal)?duplicate.journal as {account:string;cash:boolean;party?:number;debit:string;credit:string}[]:[];
    if(!lines.length)return;
    duplicateApplied.current=true;
    const target=(line:typeof lines[number])=>line.party?'party:'+line.party:'account:'+line.account;
    const cash=lines.find(l=>l.cash),other=lines.find(l=>!l.cash);
    const cashDebit=lines.find(l=>l.cash&&Number(l.debit)>0),cashCredit=lines.find(l=>l.cash&&Number(l.credit)>0);
    setF(f=>({...f,currency:duplicate.currency||options.currency,fx:String(duplicate.fx||1),
      narration:duplicate.notes||'',target:other?target(other):'',cashAccount:cash?.account||'',
      amount:String(duplicate.total||''),receiptMode:'on-account',
      toAccount:cashDebit?.account||'',fromAccount:cashCredit?.account||''}));
    if(kind==='journal')setJournal(lines.map(l=>({target:target(l),debit:Number(l.debit)?l.debit:'',credit:Number(l.credit)?l.credit:''})));
    if(duplicate.voucherDetails)setDetails(duplicate.voucherDetails);
    if(correcting&&duplicate.receiptMode)setF(f=>({...f,receiptMode:duplicate.receiptMode}));
    if(duplicate.voucherType){const t=options.types.find(t=>t.id===duplicate.voucherType);if(t&&t.name!==names[kind])setTypeId(String(t.id));}
    setNotice((correcting?'Loaded for correction: ':'Copied from ')+duplicate.number+'. Review the details before accepting.');
  },[duplicate,resume,options,kind,correcting]);
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if(document.querySelector('dialog[open]'))return;if(event.altKey&&event.key.toLowerCase()==='c'){event.preventDefault();onMasters();return;}if(event.ctrlKey&&event.key.toLowerCase()==='a'){event.preventDefault();if(!busy&&!parentBusy)form.current?.requestSubmit();}if(event.ctrlKey&&event.key.toLowerCase()==='h'){event.preventDefault();if(invoice){setMode(m=>m==='item'?'accounting':'item');setItems([freshItem()]);change('ledger','');}else if(cashVoucher)setDoubleEntry(v=>!v);}if(event.key==='F10'){event.preventDefault();form.current?.querySelector<HTMLSelectElement>('[aria-label="Voucher category"]')?.focus();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[busy,parentBusy,invoice,cashVoucher]);
  const accountOptions=(rows:Account[]):SearchOption[]=>rows.map(a=>({id:a.code,name:a.name,detail:a.code+' · '+a.kind}));
  const targets:SearchOption[]=[...(options?.parties??[]).map(p=>({id:'party:'+p.id,name:p.name,detail:p.kind})),...(options?.accounts??[]).filter(a=>a.code.split(':').at(-1)!=='1400'&&!['1300','2100'].includes(a.code.split(':').at(-1)??'')).map(a=>({id:'account:'+a.code,name:a.name,detail:a.code+' · '+a.kind}))];
  const cashOptions=accountOptions(options?.accounts.filter(a=>a.cash)??[]);
  const partyKind=['invoice','sale-order'].includes(kind)?'customer':'supplier';
  const partyOptions:SearchOption[]=[...(options?.parties??[]).filter(p=>p.kind===partyKind).map(p=>({id:String(p.id),name:p.name,detail:p.kind})),
    ...(kind==='invoice'?cashOptions.map(a=>({...a,id:'cash:'+a.id})):[])];
  const balance=(target:string)=>{const [type,id]=target.split(/:(.*)/s);const value=type==='party'?options?.parties.find(p=>String(p.id)===id)?.balance:options?.accounts.find(a=>a.code===(type==='account'?id:target))?.balance;return value?money(Math.abs(Number(value)))+(Number(value)>0?' Dr':Number(value)<0?' Cr':''):'0.00';};
  const net=(row:Item)=>row.originalLine?round(Number(row.originalNet)*Number(row.quantity)/Number(row.originalQuantity)):round(Number(row.quantity||0)*Math.round(Number(row.rate||0)*(1-Number(row.discount||0)/100)*1e6)/1e6);
  const taxes=(row:Item)=>{if(row.originalLine)return round(Number(row.originalTax)*Number(row.quantity)/Number(row.originalQuantity));if(f.taxMode==='none')return 0;const rate=Number(row.taxRate||0);if(f.taxMode==='split'){const one=Math.round(rate/2*10000)/10000;return round(net(row)*one/100)+round(net(row)*(rate-one)/100);}return round(net(row)*rate/100);};
  const total=items.reduce((sum,row)=>sum+net(row)+(invoice||note?taxes(row):0),0);
  const quantities=new Map<string,number>();for(const row of items){const unit=options?.products.find(p=>String(p.id)===row.product)?.unit;if(unit)quantities.set(unit,(quantities.get(unit)??0)+Number(row.quantity||0));}
  const allocationParty=options?.parties.find(p=>f.target==='party:'+p.id);
  const canAllocate=cashVoucher&&allocationParty?.kind===(kind==='receipt'?'customer':'supplier');
  const billReferences=kind==='receipt'?(options?.openInvoices??[]):(options?.openBills??[]);
  const original=options?.originals.find(d=>String(d.id)===f.document);
  const managedFx = !note && (usesUsdMaster(f.currency,options?.currency) || (!!f.currency && f.currency===options?.currency));
  const effectiveFx = note && original ? original.fx : managedFx ? (f.fx || masterExchangeRate(masterRates,f.currency,options?.currency ?? '',date)) : f.fx;
  const chooseOriginal=(id:string)=>{change('document',id);const doc=options?.originals.find(d=>String(d.id)===id);if(!doc)return;setF(f=>({...f,document:id,currency:doc.currency,fx:doc.fx}));setItems(doc.items.map(line=>({...freshItem(),description:line.description,quantity:'0',rate:line.price,originalLine:line.id,originalQuantity:line.quantity,originalNet:line.net,originalTax:line.tax})));};
  const input=(label:string,key:string,type='text',required=false)=><label>{label}<FormInput aria-label={label} required={required} type={type} step={type==='number'?'any':undefined} readOnly={key==='fx'&&note} placeholder={key==='fx'&&managedFx?'Enter a document-specific rate or use the saved default':undefined} value={key==='fx'?effectiveFx:f[key]??''} onValueChange={dateValue => change(key,dateValue)}/></label>;
  const amountInput=()=> <input aria-label="Amount" required type="number" min="0.01" step="0.01" onKeyDown={event=>{if(event.key==='Enter'&&canAllocate&&settings.showBillwise){event.preventDefault();setBillwiseOpen(true);}}} value={f.amount} onChange={e=>change('amount',e.target.value)}/>;
  const ledgerPicker=(label:string,key:string,rows:Account[])=><div><span>{label}</span><Picker label={label} value={f[key]??''} options={accountOptions(rows)} onSelect={id=>change(key,id)}/></div>;
  const save=async(event:FormEvent)=>{
    event.preventDefault();if(busy||parentBusy||!canWrite||!options)return;setError('');setNotice('');
    if(status==='regular'&&!approvedWarning.current){
      const warnings:string[]=[];
      const outgoing=kind==='payment'?f.cashAccount:kind==='transfer'?f.fromAccount:kind==='bill'&&f.purchasePayment==='cash'?f.cashAccount:'';
      const account=options.accounts.find(a=>a.code===outgoing);
      const amount=kind==='bill'?total:Number(f.amount||0);
      if(settings.warnNegativeCash&&account&&amount>0&&Number(account.balance)-amount*Number(effectiveFx||1)<0)
        warnings.push('The selected cash or bank ledger may have a negative balance.');
      if(settings.warnLongNumber&&!autoNumber&&number.length>16)warnings.push('The voucher number exceeds 16 characters.');
      if(warnings.length){setCashWarning(warnings.join(' '));return;}
    }
    approvedWarning.current=false;
    if(correcting&&(!correctionReason.trim()||status!=='regular')){setError('Enter a correction reason and use a regular voucher.');return;}
    if(status!=='regular'){
      setBusy(true);onBusy(true);
      try{
        const result=await api.post<{id:number}>('/accounting/voucher-entry/',{action:'save-draft',kind,date,status,
          commandId:command,draftId,formState:{f,items,journal,date,number,autoNumber,typeId,mode,doubleEntry,more,allocations,details}});
        setDraftId(result.data.id);setNotice('Unposted voucher saved. Open it from Day Book → Exception Reports.');await onSaved();
      }catch(e){setError(financeErrorMessage(e));}finally{setBusy(false);onBusy(false);}
      return;
    }
    if (managedFx && !effectiveFx) { setError('Save a USD exchange rate in Masters effective on or before this date.'); return; }
    const payload:Record<string,unknown>={...f,fx:effectiveFx,kind,date,commandId:command,number,autoNumber:custom?custom.numbering==='automatic':autoNumber,voucherType:custom?.id,mode,voucherDetails:details,draftId,costCentre:f.costCentre?Number(f.costCentre):undefined};
    if(correcting&&duplicate){payload.replaceId=duplicate.id;payload.correctionReason=correctionReason.trim();}
    if(['invoice','bill'].includes(kind)||order){if(!f.party&&!(kind==='invoice'&&f.salePayment==='cash')){setError('Select the customer or supplier ledger.');return;}payload.party=f.party&&!f.party.startsWith('cash:')?Number(f.party):undefined;}
    if(invoice||stock||order){if(invoice&&mode==='accounting'&&!items.some(r=>r.ledger)){setError('Select at least one particulars ledger.');return;}if((mode==='item'||stock||order)&&!items.some(r=>r.product)){setError('Select at least one stock item.');return;}if((mode==='item'||stock||order)&&items.some(r=>!r.product&&(r.rate||r.batch||r.serial))){setError('Select a stock item for each row.');return;}payload.items=items.filter(r=>invoice&&mode==='accounting'?!!r.ledger:!!r.product).map(r=>({...r,quantity:invoice&&mode==='accounting'?'1':r.quantity,description:r.description||(mode==='accounting'?options.accounts.find(a=>a.code===(r.ledger||f.ledger))?.name:'')||'',product:r.product?Number(r.product):undefined,godown:r.godown?Number(r.godown):f.godown?Number(f.godown):undefined,destination:r.destination?Number(r.destination):undefined,stockReference:r.stockReference?Number(r.stockReference):undefined}));}
    if(note){payload.document=Number(f.document);payload.items=items.filter(r=>Number(r.quantity)>0).map(r=>({originalLine:r.originalLine,quantity:r.quantity}));if(!(payload.items as unknown[]).length){setError('Enter at least one returned quantity.');return;}}
    if(cashVoucher){if(!f.target||!f.cashAccount){setError('Select the particular ledger and cash/bank account.');return;}const [type,id]=f.target.split(/:(.*)/s);payload.party=type==='party'?Number(id):undefined;payload.ledgerAccount=type==='account'?id:undefined;payload.allocations=f.receiptMode==='against-ref'?Object.entries(allocations).filter(([,n])=>Number(n)>0).map(([bill,amount])=>({bill:Number(bill),amount})):[];}
    if(kind==='journal'){payload.lines=journal.filter(r=>r.target||Number(r.debit)||Number(r.credit)).map(r=>{const [type,id]=r.target.split(/:(.*)/s);const party=options.parties.find(p=>String(p.id)===id);return {account:type==='party'?options.accounts.find(a=>a.code.split(':').at(-1)===(party?.kind==='customer'?'1300':'2100'))?.code:id,party:type==='party'?Number(id):undefined,debit:r.debit||'0',credit:r.credit||'0'};});}
    setBusy(true);onBusy(true);
    try{const response=await api.post('/accounting/voucher-entry/',payload);setNotice(`${names[kind]} ${response.data.number} saved. ${response.data.document?'Accounts and applicable stock/tax records updated.':'Transaction recorded.'}`);setDraftId(undefined);setCommand(crypto.randomUUID());setNumber('');setItems([freshItem()]);setDispatchOpen(false);setPartyOpen(false);setJournal([{target:'',debit:'',credit:''},{target:'',debit:'',credit:''}]);setAllocations({});setDetails({});change('narration','');change('amount','');await onSaved();await load();}catch(e){setError(financeErrorMessage(e));}finally{setBusy(false);onBusy(false);}
  };
  if(!options&&!error)return <p role="status">Loading voucher masters...</p>;
  const selectedParty=options?.parties.find(p=>String(p.id)===f.party||'party:'+p.id===f.target);
  const saleParty=options?.parties.find(p=>String(p.id)===f.party);
  const saleCash=options?.accounts.find(a=>'cash:'+a.code===f.party);
  const tradePartyDetails={
    billingName:saleParty?.name??saleCash?.name??'',
    mailingName:saleParty?.mailingName||saleParty?.name||saleCash?.name||'',
    address:saleParty?.address??'',state:saleParty?.state??'',country:saleParty?.country??'',
    ...details.party,
  };
  const selectType=(base:string,id?:number)=>{setTypeId(id?String(id):'');onKindChange(base);setPanel(null);};
  const typeGroups=[{title:'Accounting Vouchers',kinds:['transfer','credit-note','debit-note','journal','payment','bill','receipt','invoice']},
    {title:'Inventory Vouchers',kinds:['physical','stock-journal','delivery','receipt-note']},
    {title:'Order Vouchers',kinds:['purchase-order','sale-order']}];
  const shortcuts:Record<string,string>={transfer:'F4',payment:'F5',receipt:'F6',journal:'F7',invoice:'F8',bill:'F9','debit-note':'Alt+F5','credit-note':'Alt+F6','stock-journal':'Alt+F7',physical:'Ctrl+F7',delivery:'Alt+F8','receipt-note':'Alt+F9','sale-order':'Ctrl+F8','purchase-order':'Ctrl+F9'};
  return <VoucherExitContext.Provider value={()=>setConfirmation('quit')}><VoucherMasterContext.Provider value={canWrite?onMasters:undefined}><section className={'gold-voucher-sheet gold-voucher-'+kind} aria-label="Accounting Voucher Creation" data-mode={invoice?mode:undefined} data-show-balances={settings.showBalances} data-stripe={settings.stripe}>
    {panel==='types'&&<PrimeDialog compact title="Change Voucher Type" onClose={()=>setPanel(null)}>
      <label>Name of Voucher Type <input autoFocus value={typeQuery} onChange={e=>setTypeQuery(e.target.value)}/></label>
      <div className="prime-voucher-type-list"><button type="button" disabled={!canWrite} onClick={()=>{setPanel(null);onTypes();}}>Create</button>
        {typeGroups.map(g=>{const choices=g.kinds.filter(k=>(names[k]||'').toLowerCase().includes(typeQuery.toLowerCase()));
          const customTypes=options?.types.filter(t=>g.kinds.includes(t.base_kind)&&names[t.base_kind]!==t.name&&t.name.toLowerCase().includes(typeQuery.toLowerCase()))??[];
          return (choices.length>0||customTypes.length>0)&&<div key={g.title}><h3>{g.title}</h3>
            {choices.map(k=><button type="button" key={k} aria-pressed={kind===k&&!custom} onClick={()=>selectType(k)}>{names[k]} <small>{shortcuts[k]}</small></button>)}
            {customTypes.map(t=><button type="button" key={t.id} onClick={()=>selectType(t.base_kind,t.id)}>{t.name}</button>)}</div>;
        })}</div></PrimeDialog>}
    {panel==='mode'&&<PrimeDialog compact title="Change Voucher Mode" onClose={()=>setPanel(null)}>
      {(invoice?[['item','Item Invoice'],['accounting','Accounting Invoice']]:[['single','Single entry'],['double','Double entry']]).map(([value,label])=><button type="button" key={value}
        aria-pressed={invoice?mode===value:doubleEntry===(value==='double')} onClick={()=>{
          if(invoice&&mode!==value){setMode(value);setItems([freshItem()]);change('ledger','');}
          if(!invoice)setDoubleEntry(value==='double');setPanel(null);
        }}>{label}</button>)}</PrimeDialog>}
    {panel==='details'&&<VoucherDetailsEditor kind={kind} value={details} party={selectedParty} narration={f.narration} number={number} date={date} effectiveDate={f.effectiveDate||''} onEffectiveDate={v=>change('effectiveDate',v)}
      onNarration={v=>change('narration',v)} onNumber={v=>{setAutoNumber(false);setNumber(v);}} onSave={setDetails} onClose={()=>setPanel(null)}/>}
    {panel==='related'&&<PrimeDialog compact title="Related Reports" onClose={()=>setPanel(null)}>
      <div className="prime-voucher-detail-list">{(invoice||stock)&&<button type="button" onClick={()=>{setStockQuery('');setPanel('stock-query');}}>Stock Query · Alt+S</button>}
      <button type="button" onClick={()=>{setPanel(null);onRelated();}}>Day Book</button></div>
      <button type="button" onClick={()=>setPanel(null)}>Back to voucher</button>
    </PrimeDialog>}
    {panel==='stock-query'&&<PrimeDialog compact title="Stock Query" onClose={()=>setPanel(null)}>
      <label>Stock item <select value={stockQuery} onChange={e=>setStockQuery(e.target.value)}><option value="">Select item</option>
        {options?.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      {options?.products.filter(p=>String(p.id)===stockQuery).map(p=><p key={p.id}>Current stock: <b>{p.quantity} {p.unit}</b></p>)}
      <button type="button" onClick={()=>setPanel(null)}>Back to voucher</button>
    </PrimeDialog>}
    {panel==='configure'&&<VoucherConfiguration value={{...settings,extraFields:more}} onClose={()=>setPanel(null)} onSave={v=>{setSettings(v);setMore(v.extraFields);saveVoucherSettings(company,v);}}/>}
    {cashWarning&&<PrimeDialog compact title="Voucher warning" onClose={()=>setCashWarning('')}>
      <p>{cashWarning}</p><button type="button" onClick={()=>{setCashWarning('');approvedWarning.current=true;form.current?.requestSubmit();}}>Continue</button>
      <button type="button" onClick={()=>setCashWarning('')}>Back</button></PrimeDialog>}
    {panel==='status'&&<PrimeDialog compact title="Voucher Status" onClose={()=>setPanel(null)}>
      {(['regular','optional','post-dated'] as const).map(s=><button type="button" key={s} aria-pressed={status===s}
        onClick={()=>{setStatus(s);setPanel(null);}}>{s==='regular'?'Regular voucher':s==='optional'?'Optional voucher':'Post-dated voucher'}</button>)}
      <p>Optional and post-dated vouchers are saved without posting to the books.</p></PrimeDialog>}
    {correcting&&<p className="prime-voucher-status">Correcting voucher {duplicate?.number}. Accepting reverses the original and posts a replacement.</p>}
    {status!=='regular'&&<p role="status" className="prime-voucher-status">{status==='optional'?'Optional':'Post-dated'} voucher · Not posted</p>}
    {error&&<p role="alert" className="text-red-800 p-2">{error}</p>}{notice&&<p role="status" className="p-2">{notice}</p>}
    <form ref={form} noValidate={status!=='regular'} onSubmit={e=>void save(e)} onKeyDown={voucherKeyDown}><fieldset disabled={!canWrite||busy||parentBusy}><div className="prime-voucher-form-body">
      <header className="gold-voucher-heading"><select data-prime-skip aria-label="Voucher category" value={custom?'custom:'+custom.id:kind} onChange={e=>{const value=e.target.value;if(value.startsWith('custom:')){const type=options?.types.find(t=>String(t.id)===value.slice(7));if(type){setTypeId(String(type.id));onKindChange(type.base_kind);setAutoNumber(type.numbering==='automatic');}}else{setTypeId('');onKindChange(value);setAutoNumber(true);}}}>{Object.entries(names).map(([key,name])=><option key={key} value={key}>{name}</option>)}{!!options?.types.length&&<optgroup label="Custom types">{options.types.filter(t=>names[t.base_kind]&&t.name!==names[t.base_kind]).map(t=><option key={t.id} value={'custom:'+t.id}>{t.name}</option>)}</optgroup>}</select><label>No. <input aria-label="Voucher number" readOnly={custom?custom.numbering==='automatic':autoNumber} required={custom?custom.numbering==='manual':!autoNumber} value={custom?.numbering==='automatic'?custom.prefix+String(custom.next_number).padStart(custom.padding,'0'):autoNumber?'Automatic':number} onChange={e=>setNumber(e.target.value)}/></label><label className="gold-voucher-date"><DateInput data-prime-skip={settings.skipDate?true:undefined} aria-label="Voucher date"  required min={options?.startDate} value={date} onValueChange={dateValue => setDate(dateValue)}/><small>{date?new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long'}):''}</small></label></header>
      <div className="gold-voucher-modebar" data-expanded={more}><label><input data-prime-skip type="checkbox" disabled={!!custom} checked={custom?custom.numbering==='automatic':autoNumber} onChange={e=>setAutoNumber(e.target.checked)}/> Automatic numbering</label>{invoice&&<button type="button" onClick={()=>{setMode(m=>m==='item'?'accounting':'item');setItems([freshItem()]);change('ledger','');}}>{mode==='item'?'Item Invoice':'Accounting Invoice'} · Ctrl+H</button>}{cashVoucher&&<button type="button" onClick={()=>setDoubleEntry(v=>!v)}>{doubleEntry?'Double entry':'Single entry'} · Ctrl+H</button>}<button type="button" onClick={()=>setMore(v=>!v)}>More details</button><button type="button" onClick={onMasters}>Create / alter masters</button></div>
      {confirmation&&<PrimeDialog compact title={confirmation==='quit'?'Quit voucher?':'Accept voucher?'} onClose={()=>setConfirmation(null)}>
        <p>{confirmation==='quit'?'Discard this unsaved voucher?':'Save and post this voucher?'}</p>
        <button type="button" autoFocus onClick={()=>{const action=confirmation;setConfirmation(null);
          if(action==='quit')onClose();else requestAnimationFrame(()=>form.current?.requestSubmit());}}>Yes</button>
        <button type="button" onClick={()=>setConfirmation(null)}>No</button>
      </PrimeDialog>}
      {dispatchOpen&&(kind==='bill'?<VoucherReceiptDialog value={details.dispatch??{}}
        onBack={()=>{setDispatchOpen(false);focusField('Party A/c name');}}
        onAccept={value=>{setDetails(d=>({...d,dispatch:value}));setDispatchOpen(false);
          if(settings.promptPartyDetails)setPartyOpen(true);
          else focusField(mode==='item'?'Purchase ledger':'Particulars 1');}}/>:<VoucherDispatchDialog value={details.dispatch??{}}
        onBack={()=>{setDispatchOpen(false);focusField('Party A/c name');}}
        onAccept={value=>{setDetails(d=>({...d,dispatch:value}));setDispatchOpen(false);
          if(settings.promptPartyDetails)setPartyOpen(true);
          else focusField(mode==='item'?'Sales ledger':'Particulars 1');}}/>)}
      {partyOpen&&<VoucherPartyDialog purchase={kind==='bill'} value={tradePartyDetails}
        onBack={()=>{setPartyOpen(false);if(settings.promptDispatch)setDispatchOpen(true);else focusField('Party A/c name');}}
        onAccept={value=>{setDetails(d=>({...d,party:value}));setPartyOpen(false);
          focusField(mode==='item'?(kind==='bill'?'Purchase ledger':'Sales ledger'):'Particulars 1');}}/>}
      {tradeBillwiseOpen&&<TradeBillwiseDialog party={tradePartyDetails.billingName} date={date} amount={total} value={details.billwise}
        onBack={()=>{setTradeBillwiseOpen(false);focusField('Particulars '+items.length);}}
        onAccept={value=>{setDetails(d=>({...d,billwise:value}));setTradeBillwiseOpen(false);focusField('Narration');}}/>}
      {correcting&&<label>Correction reason <input required maxLength={500} value={correctionReason} onChange={e=>setCorrectionReason(e.target.value)}/></label>}
      {kind==='bill'&&(settings.supplierReference||!!f.supplierInvoiceNumber||!!f.supplierInvoiceDate)&&<div className="prime-supplier-reference">{input('Supplier Invoice No.','supplierInvoiceNumber')}{input('Date','supplierInvoiceDate','date')}</div>}
      {(invoice||order)&&<div className="gold-voucher-party"><div className="gold-voucher-pair"><span>Party A/c name :</span><Picker label="Party A/c name" value={f.party} options={partyOptions} autoAdvance={false} onSelect={id=>{
        if(!id){change('party','');return;}
        const cash=id.startsWith('cash:');
        if(id!==f.party)setDetails(d=>{const next={...d};delete next.party;delete next.dispatch;return next;});
        setF(old=>({...old,party:id,...(kind==='invoice'?{salePayment:cash?'cash':'credit',...(cash?{cashAccount:id.slice(5)}:{})}:{})}));
        if(invoice&&settings.promptDispatch)setDispatchOpen(true);
        else if(invoice&&settings.promptPartyDetails)setPartyOpen(true);
        else focusField(invoice&&mode==='item'?(kind==='invoice'?'Sales ledger':'Purchase ledger'):(invoice?'Particulars 1':'Stock item 1'));
      }}/></div><p className="gold-current-balance">Current balance : {balance(f.party.startsWith('cash:')?'account:'+f.party.slice(5):'party:'+f.party)}</p>{invoice&&mode==='item'&&<><div className="gold-voucher-pair"><span>{kind==='invoice'?'Sales ledger :':'Purchase ledger :'}</span><Picker label={kind==='invoice'?'Sales ledger':'Purchase ledger'} value={f.ledger} options={accountOptions(options?.accounts.filter(a=>kind==='invoice'?a.kind==='income':mode==='item'?a.code.split(':').at(-1)==='2300':(!a.cash&&!a.control&&['asset','expense'].includes(a.kind)))??[])} onSelect={id=>change('ledger',id)}/></div><p className="gold-current-balance">Current balance : {balance('account:'+f.ledger)}</p></>}</div>}
      {note&&<div className="gold-voucher-detail-grid"><label>Original invoice / bill<select required value={f.document} onChange={e=>chooseOriginal(e.target.value)}><option value="">Select original</option>{options?.originals.map(d=><option key={d.id} value={d.id}>{d.number} · {d.currency}</option>)}</select></label><p>{original?.number} · Return original quantities at original price, tax and FX.</p></div>}
      {invoice&&mode==='accounting'&&<div className="overflow-auto gold-invoice-grid"><table>
        <thead><tr><th>Particulars</th><th className="text-right">Amount</th><th/></tr></thead>
        <tbody>{items.map((row,index)=><tr key={index}><td>
          <Picker label={'Particulars '+(index+1)} value={row.ledger} onEmptyEnter={index>0?finishLines:undefined}
            options={accountOptions(options?.accounts.filter(a=>kind==='invoice'?a.kind==='income':!a.cash&&!a.control&&['asset','expense'].includes(a.kind))??[])}
            onSelect={value=>{update(index,'ledger',value);update(index,'description',options?.accounts.find(a=>a.code===value)?.name??'');}}/>
        </td><td><input aria-label={'Amount '+(index+1)} data-voucher-line-end={index} required={!!row.ledger} type="number" min="0.01" step="0.01"
          value={row.rate} onChange={e=>update(index,'rate',e.target.value)}/></td>
          <td>{items.length>1&&<button type="button" onClick={()=>setItems(rows=>rows.filter((_,i)=>i!==index))}>×</button>}</td></tr>)}</tbody>
      </table></div>}
      {(invoice||stock||order||note)&&!(invoice&&mode==='accounting')&&<div className="overflow-auto gold-invoice-grid"><table><thead><tr><th>{mode==='item'||stock||order?'Name of Item':'Particulars'}</th><th>Quantity</th><th>Rate</th><th>per</th>{!note&&more&&<th>Disc %</th>}{invoice&&f.taxMode!=='none'&&<th>Tax %</th>}<th className="text-right">Amount</th><th/></tr></thead><tbody>{items.map((row,index)=>{const product=options?.products.find(p=>String(p.id)===row.product);return <tr key={index}><td>{note?<span>{row.description}</span>:mode==='item'||stock||order?<Picker label={'Stock item '+(index+1)} onEmptyEnter={index>0&&!note?finishLines:undefined} value={row.product} options={options?.products.map(p=>({id:String(p.id),name:p.name,detail:p.quantity+' '+p.unit+' available'}))??[]} onSelect={value=>{update(index,'product',value);if(!row.godown)update(index,'godown',String(options?.godowns[0]?.id??''));}}/>:<Picker label={'Particulars '+(index+1)} onEmptyEnter={index>0&&!note?finishLines:undefined} value={row.ledger} options={accountOptions(options?.accounts.filter(a=>kind==='invoice'?a.kind==='income':!a.cash&&!a.control&&['asset','expense'].includes(a.kind))??[])} onSelect={value=>{update(index,'ledger',value);update(index,'description',options?.accounts.find(a=>a.code===value)?.name??'');}}/>}</td><td><input aria-label={'Quantity '+(index+1)} required type="number" min={note||kind==='physical'?'0':'0.000001'} step="0.000001" max={note?row.originalQuantity:undefined} value={row.quantity} onChange={e=>update(index,'quantity',e.target.value)}/></td><td><input data-voucher-line-end={!note&&!more&&(!invoice||f.taxMode==='none')?index:undefined} aria-label={'Rate '+(index+1)} required={!!row.product&&!['physical','stock-journal'].includes(kind)} type="number" readOnly={note} min="0" step="0.000001" value={row.rate} onChange={e=>update(index,'rate',e.target.value)}/></td><td>{product?.unit??'—'}</td>{!note&&more&&<td><input data-voucher-line-end={(!invoice||f.taxMode==='none')?index:undefined} aria-label={'Discount '+(index+1)} type="number" min="0" max="100" step="0.0001" value={row.discount} onChange={e=>update(index,'discount',e.target.value)}/></td>}{invoice&&f.taxMode!=='none'&&<td><input data-voucher-line-end={index} aria-label={'Tax rate '+(index+1)} type="number" min="0" max="100" step="0.0001" value={row.taxRate} onChange={e=>update(index,'taxRate',e.target.value)}/></td>}<td className="text-right">{invoice&&mode==='accounting'?<input aria-label={'Amount '+(index+1)} required type="number" min="0.01" step="0.01" value={row.rate} onChange={e=>update(index,'rate',e.target.value)}/>:money(net(row))}</td><td>{!note&&items.length>1&&<button type="button" onClick={()=>setItems(items.filter((_,i)=>i!==index))}>×</button>}</td></tr>;})}</tbody></table></div>}
      {cashVoucher&&!doubleEntry&&<><div className="prime-cash-account"><div className="gold-voucher-pair"><span>Account :</span><Picker label="Cash / bank account" value={f.cashAccount} options={cashOptions} onSelect={id=>change('cashAccount',id)}/></div><p className="gold-current-balance">Current balance : {balance('account:'+f.cashAccount)}</p></div><div className="gold-ledger-voucher prime-single-entry"><table><thead><tr><th>Particulars</th><th>Amount</th></tr></thead><tbody><tr><td><Picker label={kind==='payment'?'Payment ledger':'Receipt ledger'} value={f.target} options={targets} onSelect={id=>{change('target',id);change('receiptMode','on-account');setAllocations({});}}/><p className="gold-current-balance">Current balance : {balance(f.target)}</p></td><td>{amountInput()}</td></tr></tbody><tfoot><tr><td>Total</td><td>{money(f.amount)}</td></tr></tfoot></table></div></>}
      {((cashVoucher&&doubleEntry)||kind==='transfer')&&<div className="gold-ledger-voucher"><table><thead><tr><th>Particulars</th><th>{settings.debitCredit?'Debit':'To'}</th><th>{settings.debitCredit?'Credit':'By'}</th></tr></thead><tbody>{kind==='transfer'?<><tr><td>Dr <Picker label="To cash / bank" value={f.toAccount??''} options={cashOptions} onSelect={id=>change('toAccount',id)}/></td><td>{amountInput()}</td><td/></tr><tr><td>Cr <Picker label="From cash / bank" value={f.fromAccount??''} options={cashOptions} onSelect={id=>change('fromAccount',id)}/></td><td/><td>{money(f.amount)}</td></tr></>:<><tr><td>{kind==='payment'?'Dr':'Cr'} <Picker label={kind==='payment'?'Payment ledger':'Receipt ledger'} value={f.target} options={targets} onSelect={id=>{change('target',id);change('receiptMode','on-account');setAllocations({});}}/><p className="gold-current-balance">Current balance : {balance(f.target)}</p></td><td>{kind==='payment'?amountInput():''}</td><td>{kind==='receipt'?amountInput():''}</td></tr><tr><td>{kind==='payment'?'Cr':'Dr'} <Picker label="Cash / bank account" value={f.cashAccount} options={cashOptions} onSelect={id=>change('cashAccount',id)}/><p className="gold-current-balance">Current balance : {balance('account:'+f.cashAccount)}</p></td><td>{kind==='receipt'?money(f.amount):''}</td><td>{kind==='payment'?money(f.amount):''}</td></tr></>}</tbody><tfoot><tr><td>Total</td><td>{money(f.amount)}</td><td>{money(f.amount)}</td></tr></tfoot></table></div>}
      {kind==='journal'&&<div className="gold-ledger-voucher"><table><thead><tr><th>Particulars</th><th>{settings.debitCredit?'Debit':'To'}</th><th>{settings.debitCredit?'Credit':'By'}</th><th/></tr></thead><tbody>{journal.map((row,index)=><tr key={index}><td><Picker label={'Journal ledger '+(index+1)} onEmptyEnter={index>0?finishLines:undefined} value={row.target} options={targets} onSelect={target=>setJournal(rows=>rows.map((r,i)=>i===index?{...r,target}:r))}/><small>Current balance : {balance(row.target)}</small></td><td><input aria-label={'Debit '+(index+1)} data-voucher-line-end={Number(row.debit)>0?index:undefined} data-voucher-line-type="journal" type="number" min="0" step="0.01" value={row.debit} onChange={e=>setJournal(rows=>rows.map((r,i)=>i===index?{...r,debit:e.target.value,credit:Number(e.target.value)>0?'':r.credit}:r))}/></td><td><input aria-label={'Credit '+(index+1)} data-voucher-line-end={index} data-voucher-line-type="journal" type="number" min="0" step="0.01" value={row.credit} onChange={e=>setJournal(rows=>rows.map((r,i)=>i===index?{...r,credit:e.target.value,debit:Number(e.target.value)>0?'':r.debit}:r))}/></td><td>{journal.length>2&&<button type="button" onClick={()=>setJournal(journal.filter((_,i)=>i!==index))}>×</button>}</td></tr>)}</tbody><tfoot><tr><td>Total</td><td>{money(journal.reduce((n,r)=>n+Number(r.debit||0),0))}</td><td>{money(journal.reduce((n,r)=>n+Number(r.credit||0),0))}</td><td/></tr></tfoot></table></div>}
      {(more||order)&&<div className="gold-voucher-detail-grid">{(invoice||order||more)&&input('Currency','currency','text',true)}{(invoice||more)&&input('Exchange rate','fx','number',true)}{invoice&&<><label>{kind==='invoice'?'Sale payment':'Purchase payment'}<select value={kind==='invoice'?f.salePayment:f.purchasePayment} onChange={e=>change(kind==='invoice'?'salePayment':'purchasePayment',e.target.value)}><option value="credit">Credit</option><option value="cash">Paid now</option></select></label>{((kind==='invoice'?f.salePayment:f.purchasePayment)==='cash')&&ledgerPicker('Pay / receive through','cashAccount',options?.accounts.filter(a=>a.cash)??[])}{kind==='bill'&&f.purchasePayment==='cash'&&<label>Payment method<select value={f.purchaseMethod} onChange={e=>change('purchaseMethod',e.target.value)}>{['cash','bank-transfer','cheque','mobile-money','other'].map(v=><option key={v}>{v}</option>)}</select></label>}<label>Tax mode<select value={f.taxMode} onChange={e=>change('taxMode',e.target.value)}><option value="none">No tax</option><option value="single">Single tax</option><option value="split">Split tax (e.g. CGST / SGST)</option></select></label>{f.taxMode!=='none'&&ledgerPicker('Tax ledger','taxLedger',options?.accounts.filter(a=>kind==='invoice'?a.kind==='liability':a.kind==='asset'&&!a.cash&&(a.code.split(':').at(-1)==='1500'||!a.control))??[])}{f.taxMode==='split'&&ledgerPicker('Second tax ledger','taxLedger2',options?.accounts.filter(a=>kind==='invoice'?a.kind==='liability':a.kind==='asset'&&!a.cash&&(a.code.split(':').at(-1)==='1500'||!a.control))??[])}</>}{order&&input('Required date','requiredDate','date',true)}{more&&<>{input('Due date','dueDate','date')}{input('Agreed annual interest (%)','annualInterestRate','number')}{input('Salesperson','salesperson')}<label>Cost centre<select value={f.costCentre??''} onChange={e=>change('costCentre',e.target.value)}><option value="">Unassigned</option>{options?.centres.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></>}</div>}
      {(stock||invoice&&mode==='item')&&<div className="gold-stock-details">{items.map((row,index)=>{
        const product=options?.products.find(p=>String(p.id)===row.product);
        if(!product)return null;
        const needLocation=!row.godown;
        if(!more&&!needLocation&&!product.batchRequired&&!product.serialised)return null;
        return <div className="gold-voucher-detail-grid" key={index}>
          <span>Stock details · {product.name}</span>
          {(more||needLocation)&&<label>Godown<select aria-label={'Godown '+(index+1)} required={!row.stockReference} value={row.godown} onChange={e=>update(index,'godown',e.target.value)}>
            <option value="">Select location</option>{options?.godowns.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
          {kind==='stock-journal'&&<><label>Adjustment<select value={row.movementKind} onChange={e=>update(index,'movementKind',e.target.value)}><option value="journal-in">Increase</option><option value="journal-out">Decrease</option></select></label>
            <label>Destination (transfer)<select value={row.destination} onChange={e=>update(index,'destination',e.target.value)}><option value="">Adjustment only</option>{options?.godowns.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label></>}
          {(more||product.batchRequired)&&<label>Batch<input aria-label={'Batch '+(index+1)} data-voucher-detail="true"
            data-voucher-line-end={product.batchRequired&&!product.serialised?index:undefined}
            data-voucher-detail-next={product.batchRequired&&product.serialised?'Serial '+(index+1):undefined}
            required={!!product.batchRequired&&!row.stockReference} value={row.batch} onChange={e=>update(index,'batch',e.target.value)}/></label>}
          {(more||product.serialised)&&<label>Serial<input aria-label={'Serial '+(index+1)} data-voucher-detail="true"
            data-voucher-line-end={product.serialised?index:undefined} required={!!product.serialised&&!row.stockReference} value={row.serial} onChange={e=>update(index,'serial',e.target.value)}/></label>}
          {more&&(kind==='bill'||kind==='receipt-note')&&<label>Expiry<DateInput value={row.expiry} onValueChange={v=>update(index,'expiry',v)}/></label>}
          {more&&invoice&&<label>{kind==='invoice'?'Existing delivery note':'Existing receipt note'}<select value={row.stockReference} onChange={e=>update(index,'stockReference',e.target.value)}>
            <option value="">Receive / issue stock with this invoice</option>{options?.stockReferences.filter(r=>r.product===Number(row.product)&&r.kind===(kind==='invoice'?'delivery':'receipt')).map(r=><option key={r.id} value={r.id}>{r.number} · {r.quantity}</option>)}</select></label>}
        </div>;
      })}</div>}
      {canAllocate&&settings.showBillwise&&<button type="button" className="prime-billwise-open" onClick={()=>setBillwiseOpen(true)}>Bill-wise Details · {f.receiptMode==='against-ref'?'Agst Ref':f.receiptMode==='advance'?'Advance':f.receiptMode==='new-ref'?'New Ref':'On Account'}</button>}
      {canAllocate&&billwiseOpen&&<PrimeDialog title={"Bill-wise Details for: "+allocationParty?.name} onClose={()=>setBillwiseOpen(false)}><section className="gold-voucher-detail-grid" onKeyDown={e=>{
        if(e.key!=='Enter'||!(e.target instanceof HTMLElement)||e.target.matches('button'))return;
        e.preventDefault();e.stopPropagation();
        const fields=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('select,input,button'));
        fields[fields.indexOf(e.target)+1]?.focus();
      }}><label>Bill-wise allocation<select value={f.receiptMode} onChange={e=>{change('receiptMode',e.target.value);setAllocations({});}}><option value="on-account">On Account</option><option value="against-ref">Agst Ref</option><option value="advance">Advance</option><option value="new-ref">New Ref</option></select></label>{f.receiptMode==='against-ref'&&!settings.showBills&&<label>Reference number<input value={f.billReferenceNumber||''} onChange={e=>change('billReferenceNumber',e.target.value)}/></label>}{f.receiptMode==='against-ref'&&billReferences.filter(d=>f.target==='party:'+d.party&&d.currency===f.currency&&(settings.showBills||d.number===f.billReferenceNumber)).map(d=><label key={d.id}>{d.number} · {d.currency} {settings.finalBillBalance?money(d.outstanding):''}<input type="number" min="0" max={d.outstanding} step="0.01" value={allocations[d.id]??''} onChange={e=>setAllocations({...allocations,[d.id]:e.target.value})}/></label>)}<button type="button" onClick={()=>{setBillwiseOpen(false);requestAnimationFrame(()=>form.current?.querySelector<HTMLTextAreaElement>('[aria-label="Narration"]')?.focus());}}>Accept bill-wise details</button></section></PrimeDialog>}
      {(invoice||note)&&<div className="gold-voucher-taxes">{invoice&&f.taxMode!=='none'&&<div><span>{options?.accounts.find(a=>a.code===f.taxLedger)?.name??'Tax'}{f.taxMode==='split'?' + '+(options?.accounts.find(a=>a.code===f.taxLedger2)?.name??'Second tax'):''}</span><strong>{money(items.reduce((n,r)=>n+taxes(r),0))}</strong></div>}<div><strong>Total</strong><span>{[...quantities].map(([unit,n])=>n+' '+unit).join(' · ')}</span><strong>{money(total)}</strong></div></div>}
      <footer className="gold-voucher-footer"><label>Narration:<textarea aria-label="Narration" required={note||['stock-journal','physical'].includes(kind)} value={f.narration} onChange={e=>change('narration',e.target.value)} rows={2}/></label><div><button type="submit">A: Accept · Ctrl+A</button><button type="button" onClick={()=>setConfirmation('quit')}>Q: Quit</button></div></footer>
    </div></fieldset></form>
  </section></VoucherMasterContext.Provider></VoucherExitContext.Provider>;
}
