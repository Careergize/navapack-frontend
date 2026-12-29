import { useMemo, useState } from 'react';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import { PrimeDialog } from './PrimeDialog';

type Row=Record<string,unknown>;
type MatchData={transactions:Row[];journals:Row[];suggestions:(Row&{candidates:Row[]})[]};
export type MatchSeed={transaction?:number;journal?:number};

// Bank amounts have two decimal places. Keep comparisons exact even for large balances.
const minor=(value:unknown):bigint=>{
  const match=String(value??'0').match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/);
  if(!match)return 0n;
  return (match[1]? -1n:1n)*(BigInt(match[2])*100n+BigInt((match[3]??'').padEnd(2,'0')));
};
const amount=(v:bigint)=>{
  const abs=v<0n?-v:v;
  return (v<0n?'-':'')+(abs/100n).toLocaleString('en-GB')+'.'+String(abs%100n).padStart(2,'0');
};

export function PrimeBankMatch({data,bank,end,seed,canWrite,onSaved,onImport,onSmart}:{
  data:MatchData;bank:number;end:string;seed:MatchSeed;canWrite:boolean;
  onSaved:()=>void;onImport:()=>void;onSmart:()=>void;
}) {
  const [transactions,setTransactions]=useState<number[]>(seed.transaction?[seed.transaction]:[]);
  const [journals,setJournals]=useState<number[]>(seed.journal?[seed.journal]:[]);
  const [confirm,setConfirm]=useState(false),[bankDate,setBankDate]=useState(''),[notes,setNotes]=useState('');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const totals=useMemo(()=>{
    const selectedBank=data.transactions.filter(r=>transactions.includes(Number(r.id)));
    const selectedBooks=data.journals.filter(r=>journals.includes(Number(r.id)));
    const total=(rows:Row[])=>rows.reduce((n,r)=>n+minor(r.amount),0n);
    const dates=[...selectedBank,...selectedBooks].map(r=>String(r.date)).sort();
    return {bank:total(selectedBank),books:total(selectedBooks),latest:dates.at(-1)??'',
      valid:selectedBank.length===transactions.length&&selectedBooks.length===journals.length};
  },[data,transactions,journals]);
  const toggle=(id:number,set:(fn:(ids:number[])=>number[])=>void)=>set(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);
  const ready=!!transactions.length&&!!journals.length&&totals.valid&&totals.bank===totals.books;
  const submit=async()=>{setBusy(true);setError('');try{
    await api.post('/accounting/banking/',{action:'reconcile',bank,transactions,journals,bankDate,notes});
    setConfirm(false);setTransactions([]);setJournals([]);setNotes('');onSaved();
  }catch(e){setError(financeErrorMessage(e));}finally{setBusy(false);}};
  const suggest=(id:number)=>{const suggestion=data.suggestions.find(s=>Number(s.transaction)===id);
    const strong=suggestion?.candidates.filter(c=>c.strong);
    if(!strong?.length)return;
    setTransactions([id]);setJournals(strong.map(c=>Number(c.journal)));
  };
  return <div className="pb-match">
    <div className="pb-match-toolbar"><span>Select bank rows and book entries with equal totals.</span>
      <button onClick={onImport}>Import Statement</button><button onClick={onSmart}>Smart Matching</button></div>
    <div className="pb-match-columns">
      <section><h3>Available Only in Bank</h3><div className="pb-match-head"><span>Statement / reference</span><span>Amount</span></div>
        {data.transactions.map(r=><div className="pb-match-line" key={String(r.id)}>
          <label><input type="checkbox" checked={transactions.includes(Number(r.id))} onChange={()=>toggle(Number(r.id),setTransactions)}/>
            <span><b>{String(r.date)} · {String(r.reference||'No reference')}</b><small>{String(r.description??'')}</small></span></label>
          <strong>{amount(minor(r.amount))}</strong>
          {data.suggestions.some(s=>Number(s.transaction)===Number(r.id)&&s.candidates.some(c=>c.strong))&&
            <button onClick={()=>suggest(Number(r.id))}>Review suggestion</button>}
        </div>)}{!data.transactions.length&&<p>No unmatched bank rows.</p>}</section>
      <section><h3>Available Only in Books</h3><div className="pb-match-head"><span>Voucher / ledger</span><span>Amount</span></div>
        {data.journals.map(r=><div className="pb-match-line" key={String(r.id)}>
          <label><input type="checkbox" checked={journals.includes(Number(r.id))} onChange={()=>toggle(Number(r.id),setJournals)}/>
            <span><b>{String(r.date)} · {String(r.number)}</b><small>{String(r.party||r.notes||'')}</small></span></label>
          <strong>{amount(minor(r.amount))}</strong>
        </div>)}{!data.journals.length&&<p>No unmatched book entries.</p>}</section>
    </div>
    <footer className="pb-match-footer"><span>Bank <b>{amount(totals.bank)}</b></span><span>Books <b>{amount(totals.books)}</b></span>
      <span>Difference <b>{amount(totals.bank-totals.books)}</b></span>
      <button disabled={!canWrite||!ready} onClick={()=>{setBankDate(totals.latest||end);setError('');setConfirm(true);}}>Reconcile selected</button></footer>
    {confirm&&<PrimeDialog compact title="Confirm Bank Reconciliation" busy={busy} onClose={()=>setConfirm(false)}>
      <form onSubmit={e=>{e.preventDefault();if(ready)void submit();}}>
        <p>{transactions.length} bank row(s) and {journals.length} book entry/entries · {amount(totals.bank)}</p>
        <label>Bank date <input type="date" required min={totals.latest} max={end} value={bankDate} onChange={e=>setBankDate(e.target.value)}/></label>
        <label>Notes <input value={notes} onChange={e=>setNotes(e.target.value)}/></label>
        {error&&<p role="alert">{error}</p>}<button disabled={busy||!ready}>Confirm reconciliation</button>
        <button type="button" disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>
      </form></PrimeDialog>}
  </div>;
}
