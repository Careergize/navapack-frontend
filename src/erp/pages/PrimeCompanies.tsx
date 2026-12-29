import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { DateInput } from '../../components/DateInput';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import { PrimeDialog } from './PrimeDialog';
import type { CompanyChoice } from './FinanceComplete';
import './prime-companies.css';

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const currencies: Record<string, [string,string]> = {
  UGX: ['USh','Uganda Shilling'], INR: ['₹','Indian Rupees'],
  USD: ['$','US Dollars'], GBP: ['£','Pounds Sterling'], EUR: ['€','Euro'],
  KES: ['KSh','Kenya Shilling'], TZS: ['TSh','Tanzanian Shilling'],
};
const emptyDetails = {
  mailingName:'', address:'', state:'', country:'Uganda', pincode:'', telephone:'',
  mobile:'', fax:'', email:'', website:'', currencySymbol:'USh', currencyName:'Uganda Shilling',
};
type Details = typeof emptyDetails;

export function PrimeCompanies({companies,current,canConfigure,onSelect,onReload,onAccess,onBack}: {
  companies:CompanyChoice[]; current:number; canConfigure:boolean;
  onSelect:(id:number)=>void; onReload:()=>Promise<void>; onAccess:()=>void; onBack:()=>void;
}) {
  const [view,setView] = useState<'list'|'create'>('list');
  const [form,setForm] = useState(() => ({
    company:'', currency:'UGX', financialYearStart:localToday().slice(0,4)+'-01-01',
    startDate:localToday().slice(0,4)+'-01-01', details:{...emptyDetails},
  }));
  const [mailingEdited,setMailingEdited] = useState(false);
  const [confirm,setConfirm] = useState(false);
  const [quitConfirm,setQuitConfirm] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [selecting,setSelecting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const update = (key:keyof Details,value:string) => setForm(p=>({...p,details:{...p.details,[key]:value}}));
  const startCreate = () => {
    const date=localToday();
    setForm({company:'',currency:'UGX',financialYearStart:date.slice(0,4)+'-01-01',
      startDate:date.slice(0,4)+'-01-01',details:{...emptyDetails}});
    setMailingEdited(false); setError(''); setView('create');
  };
  const quit = () => {setView('list');setError('');setConfirm(false);setQuitConfirm(false);setSelecting(false);};
  useEffect(()=>{
    if(view==='create') formRef.current?.querySelector<HTMLInputElement>('input[name=company]')?.focus();
    else listRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  },[view,selecting]);
  const requestSave = (e:FormEvent) => {
    e.preventDefault();setError('');
    if(!form.company.trim()) {setError('Enter a company name.');return;}
    if(!/^[A-Z]{3}$/.test(form.currency)) {setError('Enter a three-letter currency code.');return;}
    if(!form.financialYearStart || !form.startDate || form.financialYearStart>form.startDate) {
      setError('Books must begin on or after the financial year begins.');return;
    }
    setConfirm(true);
  };
  const save = async () => {
    setBusy(true);setError('');
    try {
      const {data}=await api.post<{id:number}>('/accounting/companies/',{
        ...form, company:form.company.trim(),
        details:{...form.details,mailingName:form.details.mailingName.trim()||form.company.trim()},
      });
      await onReload();setConfirm(false);onSelect(data.id);
    } catch(e) {setConfirm(false);setError(financeErrorMessage(e));}
    finally {setBusy(false);}
  };
  const handleKeys = (e:KeyboardEvent<HTMLFormElement>) => {
    if(e.key==='Escape') {e.preventDefault();e.stopPropagation();setQuitConfirm(true);return;}
    if((e.altKey && e.key.toLowerCase()==='a') || (e.ctrlKey && e.key==='Enter')) {
      e.preventDefault();e.stopPropagation();formRef.current?.requestSubmit();return;
    }
    if(e.key!=='Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.target instanceof HTMLButtonElement ||
      e.target instanceof HTMLTextAreaElement) return;
    e.preventDefault();
    const fields=Array.from(formRef.current?.querySelectorAll<HTMLElement>(
      'input:not([type=hidden]):not([type=date]):not([aria-hidden=true]),select,textarea'
    )??[]).filter(el=>!el.hasAttribute('disabled'));
    const index=fields.indexOf(e.target as HTMLElement);
    if(index>=0 && index<fields.length-1) fields[index+1].focus();
    else formRef.current?.requestSubmit();
  };
  const field = (label:string,key:keyof Details,maxLength:number) => <label className="pc-field">
    <span>{label}</span><input maxLength={maxLength} value={form.details[key]}
      onChange={e=>{if(key==='mailingName')setMailingEdited(true);update(key,e.target.value);}}/>
  </label>;
  const actions = <aside className="pc-actions" aria-label="Company actions">
    {view==='create' ? <>
      <button disabled={busy} onClick={()=>formRef.current?.requestSubmit()}><b>A</b> Accept</button>
      <button disabled={busy} onClick={()=>setQuitConfirm(true)}><b>Esc</b> Quit</button>
    </> : <>
      {canConfigure&&<button onClick={startCreate}>Create Company</button>}
      <button onClick={()=>setSelecting(true)}>Select Company</button>
      {canConfigure&&<button onClick={onAccess}>Company Access</button>}
      <button onClick={onBack}><b>Esc</b> Back</button>
    </>}
  </aside>;
  if(view==='list') return <section className="pc-company-list" aria-label="Company selection">
    <div className="pc-list-panel" ref={listRef} onKeyDown={e=>{
      if(e.key==='Escape') {e.preventDefault();e.stopPropagation();if(selecting)setSelecting(false);else onBack();return;}
      if(e.key==='ArrowDown'||e.key==='ArrowUp') {
        e.preventDefault();const buttons=Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);
        const i=buttons.indexOf(e.target as HTMLButtonElement);
        buttons[(i+(e.key==='ArrowDown'?1:buttons.length-1))%buttons.length]?.focus();
      }
    }}>
      <h2>{selecting?'Select Company':'List of Companies'}</h2>
      {selecting ? companies.map(c=><button key={c.id} className={c.id===current?'pc-current':''}
        onClick={()=>onSelect(c.id)}>{c.company}</button>) : <>
        {companies.map(c=><button key={c.id} className={c.id===current?'pc-current':''}
          onClick={()=>onSelect(c.id)}>{c.company}</button>)}
        <div className="pc-list-divider"/>
        {canConfigure&&<button onClick={startCreate}>Create Company</button>}
        <button onClick={()=>setSelecting(true)}>Select Company</button>
        {canConfigure&&<button onClick={onAccess}>Company Access</button>}
      </>}
      {selecting&&<button onClick={()=>setSelecting(false)}>Esc: Back</button>}
    </div>
    {actions}
  </section>;
  return <section className="pc-create-screen">
    <div className="pc-title">Company Creation</div>
    <form ref={formRef} onSubmit={requestSave} onKeyDown={handleKeys}>
      <div className="pc-form-body">
        <div className="pc-address-fields">
          <label className="pc-field"><span>Company Name</span><input name="company" required maxLength={200}
            value={form.company} onChange={e=>{const company=e.target.value;setForm(p=>({...p,company,
              details:{...p.details,mailingName:mailingEdited?p.details.mailingName:company}}));}}/></label>
          {field('Mailing Name','mailingName',200)}
          <label className="pc-field pc-address"><span>Address</span><textarea rows={3} maxLength={1000}
            value={form.details.address} onChange={e=>update('address',e.target.value)}/></label>
          {field('State','state',120)}
          {field('Country','country',120)}
          {field('Pincode','pincode',30)}
          {field('Telephone','telephone',50)}
          {field('Mobile','mobile',50)}
          {field('Fax','fax',50)}
          {field('E-mail','email',254)}
          {field('Website','website',250)}
        </div>
        <div className="pc-year-fields">
          <label className="pc-field"><span>Financial year beginning from</span><DateInput required
            value={form.financialYearStart} onValueChange={v=>setForm(p=>({...p,financialYearStart:v}))}/></label>
          <label className="pc-field"><span>Books beginning from</span><DateInput required
            value={form.startDate} onValueChange={v=>setForm(p=>({...p,startDate:v}))}/></label>
        </div>
      </div>
      <div className="pc-currency-fields">
        <h3>Base Currency Information</h3>
        <label className="pc-field"><span>Currency Code</span><input required maxLength={3} value={form.currency}
          onChange={e=>{const currency=e.target.value.toUpperCase();const pair=currencies[currency];
            setForm(p=>({...p,currency,details:{...p.details,currencySymbol:pair?.[0]??p.details.currencySymbol,
              currencyName:pair?.[1]??p.details.currencyName}}));}} list="pc-currency-codes"/>
          <datalist id="pc-currency-codes">{Object.keys(currencies).map(c=><option key={c} value={c}/>)}</datalist>
        </label>
        {field('Base Currency Symbol','currencySymbol',12)}
        {field('Formal Name','currencyName',100)}
      </div>
      {error&&<p role="alert" className="pc-error">{error}</p>}
    </form>
    {confirm&&<PrimeDialog title="Accept Company Creation?" busy={busy} onClose={()=>setConfirm(false)} compact>
      <p>Create {form.company} with books beginning {form.startDate}?</p>
      <div className="pc-confirm"><button disabled={busy} onClick={()=>setConfirm(false)}>No</button>
        <button disabled={busy} onClick={()=>void save()}>Yes</button></div>
    </PrimeDialog>}
    {quitConfirm&&<PrimeDialog title="Quit?" onClose={()=>setQuitConfirm(false)} compact>
      <div className="pc-confirm"><button onClick={quit}>Yes</button>
        <button onClick={()=>setQuitConfirm(false)}>No</button></div>
    </PrimeDialog>}
    {actions}
  </section>;
}
