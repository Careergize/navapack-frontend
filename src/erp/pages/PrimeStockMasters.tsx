import { NumberInput } from '@erp/components/ui/NumberInput';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@erp/lib/api';
import { financeErrorMessage } from '@erp/lib/financeApiErrors';
import './prime-stock-masters.css';

type Kind = 'items' | 'group' | 'category' | 'unit' | 'godown';
type Master = {id:number;kind:string;name:string;alias?:string;formal_name?:string;parent_id:number|null;job_worker:string};
type Product = {id:number;name:string;alias?:string;dutyRate?:string;sku:string;unitId:number;groupId:number|null;categoryId:number|null;unit:string;valuation:string;reorder:string;serialised:boolean;batchRequired:boolean;sourceReference:string;openingQuantity:string;openingRate:string;openingValue:string;hasMovements:boolean};
const labels:Record<Kind,string>={items:'Stock Item',group:'Stock Group',category:'Stock Category',unit:'Unit',godown:'Location / Godown'};
const kinds=Object.keys(labels) as Kind[];
const blank=()=>({name:'',alias:'',parent:'',formalName:'',jobWorker:'',sku:'',unit:'',group:'',category:'',valuation:'average',reorder:'0',dutyRate:'0',serialised:false,batchRequired:false,sourceReference:'',openingQuantity:'',openingRate:'',openingBatch:'',openingSerial:''});
type Fields=ReturnType<typeof blank>;

export function PrimeStockMasters({initialKind,initialCreate=false,companyName,masters,products,currency,canWrite,onReload,onExit,onCompany}:{
  initialKind:Kind;initialCreate?:boolean;companyName:string;masters:Master[];products:Product[];currency:string;canWrite:boolean;onReload:()=>Promise<void>;onExit:()=>void;onCompany:()=>void;
}) {
  const [kind,setKind]=useState<Kind>(initialKind),[edit,setEdit]=useState<number|null|undefined>(initialCreate&&canWrite?null:undefined);
  const [fields,setFields]=useState<Fields>(blank),[selected,setSelected]=useState(0),[picker,setPicker]=useState(false);
  const [filter,setFilter]=useState(''),[filterOpen,setFilterOpen]=useState(false),[groupFilter,setGroupFilter]=useState('');
  const [showOpening,setShowOpening]=useState(true),[advanced,setAdvanced]=useState(false),[configure,setConfigure]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [headerMenu,setHeaderMenu]=useState<'data'|'help'|null>(null);
  const [subMaster,setSubMaster]=useState<{kind:string;field:'parent'|'unit'|'group'|'category'}|null>(null);
  const [subName,setSubName]=useState(''),[subAlias,setSubAlias]=useState(''),[subFormal,setSubFormal]=useState('');
  const subForm=useRef<HTMLFormElement>(null);
  const form=useRef<HTMLFormElement>(null),list=useRef<HTMLDivElement>(null);
  const rows=kind==='items'?products:masters.filter(m=>m.kind===kind);
  const filtered=rows.filter(r=>r.name.toLowerCase().includes(filter.toLowerCase())&&
    (!groupFilter||(kind==='items'?(r as Product).groupId===Number(groupFilter):(r as Master).parent_id===Number(groupFilter)))).sort((a,b)=>a.name.localeCompare(b.name));
  const set=<K extends keyof Fields>(key:K,value:Fields[K])=>setFields(f=>({...f,[key]:value}));
  const options=(k:string)=>masters.filter(m=>m.kind===k).sort((a,b)=>a.name.localeCompare(b.name));
  const nameOf=(id:number|null)=>masters.find(m=>m.id===id)?.name??'Primary';
  const openCompany=()=>{if(edit===undefined||window.confirm('Leave this master without saving?'))onCompany();};
  const changeKind=(k:Kind)=>{if(edit!==undefined&&!window.confirm('Leave this master without saving?'))return;setKind(k);setEdit(undefined);setSelected(0);setFilter('');setGroupFilter('');setPicker(false);setError('');setFilterOpen(false);};
  const exportRows=()=>{
    const data:unknown[][]=kind==='items'?[['Name','Under','Quantity','Rate','Per','Value'],...(filtered as Product[]).map(p=>[p.name,nameOf(p.groupId),p.openingQuantity,p.openingRate,p.unit,p.openingValue])]:
      [['Name','Under'],...(filtered as Master[]).map(m=>[m.name,nameOf(m.parent_id)])];
    const csv=data.map(row=>row.map(v=>{const s=String(v??'');return '"'+(/^[=+@-]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';}).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='stock-'+kind+'.csv';a.click();URL.revokeObjectURL(url);
  };
  const saveSubMaster=async(e:FormEvent)=>{
    e.preventDefault();if(!subMaster||busy)return;
    setBusy(true);setError('');
    try{
      const result=await api.post('/accounting/stock-workspace/',{action:'master',kind:subMaster.kind,name:subName,alias:subAlias,formalName:subFormal});
      set(subMaster.field,String(result.data.id));setSubMaster(null);
      try{await onReload();}catch(e){setError('Master saved. Refresh the list before continuing. '+financeErrorMessage(e));}
    }catch(e){setError(financeErrorMessage(e));}finally{setBusy(false);}
  };
  const open=(id:number|null)=>{
    setError('');
    const row=rows.find(r=>r.id===id);
    if(id!==null&&!row)return;
    if(kind==='items'&&row){
      const p=row as Product;
      setFields({...blank(),name:p.name,alias:p.alias??'',dutyRate:p.dutyRate??'0',sku:p.sku,unit:String(p.unitId),group:String(p.groupId??''),category:String(p.categoryId??''),
        valuation:p.valuation,reorder:p.reorder,serialised:p.serialised,batchRequired:p.batchRequired,sourceReference:p.sourceReference,
        openingQuantity:p.openingQuantity,openingRate:p.openingRate});
    }else if(row){
      const m=row as Master;
      setFields({...blank(),name:m.name,alias:m.alias??'',parent:String(m.parent_id??''),formalName:m.formal_name??'',jobWorker:m.job_worker??''});
    }else setFields(blank());
    setEdit(id);
  };
  const save=async(e:FormEvent)=>{
    e.preventDefault();if(busy||!canWrite)return;
    setBusy(true);setError('');
    try{
      const payload=kind==='items'?{action:'product',...fields,id:edit??undefined,
        sku:fields.sku.trim()||'STK-'+crypto.randomUUID().slice(0,12)}:
        {action:'master',kind,id:edit??undefined,name:fields.name,alias:fields.alias,parent:fields.parent||undefined,formalName:fields.formalName,jobWorker:fields.jobWorker};
      const result=await api.post('/accounting/stock-workspace/',payload);
      setEdit(undefined);setFilter('');setGroupFilter('');
      try{await onReload();}catch(e){setError('Saved. Refresh the list to see the latest data. '+financeErrorMessage(e));}
      setSelected(0);
      // The saved record can be found again in the alphabetical list.
      if(result.data.id) setTimeout(()=>list.current?.querySelector('[data-selected="true"]')?.scrollIntoView({block:'nearest'}),0);
    }catch(e){setError(financeErrorMessage(e));}finally{setBusy(false);}
  };
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented)return;
      if(e.key==='Escape'){e.preventDefault();if(subMaster){setSubMaster(null);setError('');}else if(headerMenu)setHeaderMenu(null);else if(picker)setPicker(false);else if(configure)setConfigure(false);else if(filterOpen)setFilterOpen(false);else if(edit!==undefined)setEdit(undefined);else onExit();return;}
      if(subMaster){if(e.ctrlKey&&e.key.toLowerCase()==='a'){e.preventDefault();subForm.current?.requestSubmit();}return;}
      if(headerMenu)return;
      if(e.key==='F1'){e.preventDefault();setHeaderMenu('help');return;}
      if(e.ctrlKey&&e.key.toLowerCase()==='a'&&edit!==undefined){e.preventDefault();form.current?.requestSubmit();return;}
      if(picker||configure)return;
      if(edit!==undefined){
        if(e.altKey&&e.key.toLowerCase()==='c'&&e.target instanceof HTMLSelectElement&&e.target.dataset.masterKind){
          e.preventDefault();setSubName('');setSubAlias('');setSubFormal('');setError('');
          setSubMaster({kind:e.target.dataset.masterKind,field:e.target.dataset.masterField as 'parent'|'unit'|'group'|'category'});return;
        }
        if(e.key==='F10'){e.preventDefault();setPicker(true);}else if(e.key==='F12'){e.preventDefault();setConfigure(true);}
        else if(e.key.toLowerCase()==='i'&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLSelectElement)){e.preventDefault();setAdvanced(v=>!v);}
        else if(['F11','F2','F3'].includes(e.key))e.preventDefault();return;
      }
      if(e.key==='F10'){e.preventDefault();setPicker(true);}
      else if(e.key==='F12'){e.preventDefault();setConfigure(true);}
      else if(e.key==='F4'){e.preventDefault();setFilterOpen(true);}
      else if(e.target instanceof HTMLElement&&e.target.matches('input,select,textarea'))return;
      else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setSelected(n=>Math.max(0,Math.min(filtered.length-1,n+(e.key==='ArrowDown'?1:-1))));}
      else if(e.key==='Enter'&&filtered[selected]&&canWrite){e.preventDefault();open(filtered[selected].id);}
      else if(e.key.toLowerCase()==='c'&&canWrite){e.preventDefault();open(null);}
      else if(e.key.toLowerCase()==='q'){e.preventDefault();onExit();}
      else if(e.key.toLowerCase()==='g'){e.preventDefault();setPicker(true);}
      else if(e.key.toLowerCase()==='k'){e.preventDefault();openCompany();}
      else if(e.key.toLowerCase()==='y'){e.preventDefault();setHeaderMenu('data');}
      else if(e.key.toLowerCase()==='e'){e.preventDefault();exportRows();}
      else if(e.key.toLowerCase()==='p'){e.preventDefault();window.print();}
    };
    window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);
  });
  useEffect(()=>{list.current?.querySelector('[data-selected="true"]')?.scrollIntoView({block:'nearest'});},[selected,kind]);
  const input=(label:string,key:'name'|'alias'|'formalName'|'jobWorker'|'sku'|'reorder'|'dutyRate'|'sourceReference'|'openingQuantity'|'openingRate'|'openingBatch'|'openingSerial',numeric=false,disabled=false)=>
    <label className="ps-field">{label}<NumberInput autoFocus={key==='name'} value={fields[key]} required={key==='name'} disabled={disabled}
      type={numeric?'number':'text'} min={numeric?'0':undefined} step={numeric?'0.000001':undefined}
      onChange={e=>set(key,e.target.value)}/></label>;
  const select=(label:string,key:'parent'|'unit'|'group'|'category',type:string,required=false)=>
    <label className="ps-field">{label}<select data-master-kind={type} data-master-field={key} title="Alt+C to create a new master" value={fields[key]} required={required} onChange={e=>set(key,e.target.value)}>
      <option value="">{key==='parent'?'Primary':'Select '+label.toLowerCase()}</option>
      {options(type).filter(m=>!(key==='parent'&&m.id===edit)).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
    </select></label>;
  const unitName=masters.find(m=>String(m.id)===fields.unit)?.name??'';
  const currentProduct=kind==='items'?products.find(p=>p.id===edit):undefined;
  const openingLocked=Boolean(currentProduct?.hasMovements);
  const title=edit===undefined?'List of '+labels[kind]+'s':labels[kind]+(edit===null?' Creation':' Alteration');
  return <div className="ps-screen" role="region" aria-label={title}>
    <div className="ps-header"><div className="ps-brand">NavaPack<small>Accounting</small></div>
      <nav><button onClick={openCompany}>K: Company</button><button onClick={()=>setHeaderMenu('data')}>Y: Data</button>
        <button onClick={()=>setPicker(true)}>G: Go To</button><button onClick={exportRows}>E: Export</button>
        <button onClick={()=>window.print()}>P: Print</button><button onClick={()=>setHeaderMenu('help')}>F1: Help</button></nav></div>
    <div className="ps-title"><strong>{title}</strong><b>{companyName}</b><button onClick={()=>edit===undefined?onExit():setEdit(undefined)} aria-label="Close">×</button></div>
    {edit===undefined?<div className="ps-body"><main className="ps-main">
      <div className="ps-caption">List of {labels[kind]}s <span>Under <b>{groupFilter?nameOf(Number(groupFilter)):'All'}</b></span></div>
      {error&&<p className="ps-error" role="alert">{error}</p>}
      {filterOpen&&<div className="ps-filters"><label>Filter <input autoFocus value={filter} onChange={e=>{setFilter(e.target.value);setSelected(0);}}/></label>
        {(kind==='items'||kind==='group'||kind==='category')&&<label>Under <select value={groupFilter} onChange={e=>{setGroupFilter(e.target.value);setSelected(0);}}><option value="">All</option>{options(kind==='items'?'group':kind).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
        <button onClick={()=>{setFilter('');setGroupFilter('');setFilterOpen(false);}}>Clear</button><button onClick={()=>setFilterOpen(false)}>Accept</button></div>}
      <div className={'ps-grid ps-head'+(kind==='items'?'':' ps-simple')}><b>Name</b><b>{kind==='items'?'Under':'Under'}</b>{kind==='items'&&showOpening&&<><b>Quantity</b><b>Rate</b><b>Per</b><b>Value</b></>}</div>
      <div ref={list} className="ps-list">{[...filtered].sort((a,b)=>a.name.localeCompare(b.name)).map((r,i)=>{
        const p=kind==='items'?r as Product:null;
        // Selection follows the same alphabetical order shown on screen.
        return <div key={r.id} data-selected={selected===i} className={'ps-grid ps-row'+(p&&showOpening?'':' ps-simple')+(selected===i?' ps-selected':'')}
          onClick={()=>setSelected(i)} onDoubleClick={()=>canWrite&&open(r.id)}>
          <span>{r.name}</span><span>{p?nameOf(p.groupId):(r as Master).parent_id?nameOf((r as Master).parent_id):'Primary'}</span>
          {p&&showOpening&&<><span>{p.openingQuantity?Number(p.openingQuantity).toLocaleString():''} {p.openingQuantity?p.unit:''}</span><span>{p.openingRate?Number(p.openingRate).toLocaleString():''}</span><span>{p.openingQuantity?p.unit:''}</span><span>{p.openingValue?Number(p.openingValue).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}):''}</span></>}
        </div>;
      })}{!filtered.length&&<p className="ps-empty">No {labels[kind].toLowerCase()}s found.</p>}</div>
    </main><aside className="ps-side">
      <button onClick={()=>setFilterOpen(v=>!v)}>F4 <span>Filter / Under</span></button>
      <button onClick={()=>setPicker(true)}>F10 <span>Other Masters</span></button>
      <button className="ps-side-bottom" onClick={()=>setConfigure(true)}>F12 <span>Configure</span></button>
    </aside></div>:<div className="ps-editor-wrap"><form ref={form} className={'ps-editor'+(kind==='items'?'':' ps-master-short')} onSubmit={e=>void save(e)} onKeyDown={e=>{
      if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();const inputs=Array.from(form.current?.querySelectorAll<HTMLElement>('input:not(:disabled),select:not(:disabled)')??[]);inputs[inputs.indexOf(e.target)+1]?.focus();}
    }}>
      <fieldset disabled={busy||!canWrite}>
        <div className="ps-name">{input('Name','name',false,Boolean(currentProduct?.hasMovements))}{input('(alias)','alias')}</div>
        <div className="ps-details"><div className="ps-primary">
          {kind==='items'?<>
            {select('Under','group','group')}{select('Units','unit','unit',true)}{advanced&&<>{select('Stock category','category','category')}
            {input('Item code (optional)','sku',false,Boolean(currentProduct?.hasMovements))}
            <label className="ps-field">Valuation method<select value={fields.valuation} disabled={Boolean(currentProduct?.hasMovements)} onChange={e=>set('valuation',e.target.value)}><option value="average">Moving average</option><option value="fifo">FIFO</option></select></label>
            {input('Reorder level','reorder',true)}{input('ERP reference','sourceReference',false,Boolean(currentProduct?.hasMovements))}
            <label className="ps-check"><input type="checkbox" checked={fields.batchRequired} disabled={Boolean(currentProduct?.hasMovements)} onChange={e=>set('batchRequired',e.target.checked)}/> Maintain batches</label>
            <label className="ps-check"><input type="checkbox" checked={fields.serialised} disabled={Boolean(currentProduct?.hasMovements)} onChange={e=>set('serialised',e.target.checked)}/> Serial number required</label></>}
          </>:<>{kind!=='unit'&&select('Under','parent',kind)}{kind==='unit'&&input('Formal name','formalName')}{kind==='godown'&&input('Job worker','jobWorker')}</>}
        </div>{kind==='items'&&<div className="ps-secondary"><b>Statutory Details</b>{input('Rate of Duty (eg 5)','dutyRate',true)}</div>}</div>
        {kind==='items'&&<div className="ps-opening" aria-label={'Opening balance in '+currency}><div className="ps-opening-grid"><span>Opening Balance</span><label>Quantity<NumberInput aria-label="Opening quantity" min="0" step="0.000001" disabled={openingLocked} value={fields.openingQuantity} onChange={e=>set('openingQuantity',e.target.value)}/></label>
          <label>Rate<NumberInput aria-label="Opening rate" min="0" step="0.000001" disabled={openingLocked} value={fields.openingRate} onChange={e=>set('openingRate',e.target.value)}/></label>
          <label>Per<input aria-label="Rate unit" readOnly value={unitName}/></label><label>Value<output>{openingLocked&&currentProduct?.openingValue?Number(currentProduct.openingValue).toLocaleString(undefined,{minimumFractionDigits:2}):(Number(fields.openingQuantity||0)*Number(fields.openingRate||0)).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</output></label></div>
          {!openingLocked&&fields.batchRequired&&input('Opening batch','openingBatch')}{!openingLocked&&fields.serialised&&input('Opening serial','openingSerial')}
          {openingLocked&&<small>Posted balances are retained. Use a stock journal for adjustments.</small>}</div>}
        {error&&<p className="ps-error" role="alert">{error}</p>}
        <div className="ps-form-actions"><button type="button" onClick={()=>setEdit(undefined)}>Esc: Quit</button><button type="submit">Ctrl+A: Accept</button></div>
      </fieldset>
    </form><aside className="ps-side"><button onClick={()=>setPicker(true)}>F10 <span>Other Masters</span></button>
      <button onClick={()=>setAdvanced(v=>!v)}>I <span>More Details</span></button>
      <button className="ps-side-bottom" onClick={()=>setConfigure(true)}>F12 <span>Configure</span></button></aside></div>}
    {edit===undefined&&<footer className="ps-footer"><button onClick={onExit}>Q: Quit</button><button disabled={!canWrite||!filtered.length} onClick={()=>open([...filtered].sort((a,b)=>a.name.localeCompare(b.name))[selected]?.id??null)}>Enter: Alter</button><button disabled={!canWrite} onClick={()=>open(null)}>C: Create</button></footer>}
    {subMaster&&<div className="ps-shade"><form ref={subForm} className="ps-popup" role="dialog" aria-modal="true" onSubmit={e=>void saveSubMaster(e)}>
      <b>{subMaster.kind==='unit'?'Unit':subMaster.kind==='group'?'Stock Group':subMaster.kind==='godown'?'Location / Godown':'Stock Category'} Creation</b>
      <label>Name<input autoFocus required value={subName} onChange={e=>setSubName(e.target.value)}/></label>
      <label>(alias)<input value={subAlias} onChange={e=>setSubAlias(e.target.value)}/></label>
      {subMaster.kind==='unit'&&<label>Formal name<input value={subFormal} onChange={e=>setSubFormal(e.target.value)}/></label>}
      {error&&<p className="ps-error" role="alert">{error}</p>}
      <button type="submit" disabled={busy}>Ctrl+A: Accept</button><button type="button" onClick={()=>{setSubMaster(null);setError('');}}>Esc: Quit</button>
    </form></div>}
    {(picker||configure||headerMenu)&&<div className="ps-shade"><div className="ps-popup" role="dialog" aria-modal="true">
      {headerMenu==='data'?<><b>Data</b><button onClick={()=>{void onReload().catch(e=>setError(financeErrorMessage(e)));setHeaderMenu(null);}}>Refresh masters</button></>:
        headerMenu==='help'?<><b>Stock masters help</b><p>C creates a master. Enter alters the selected master. Ctrl+A accepts changes. F10 opens other masters and F12 opens configuration.</p></>:
        picker?<><b>List of Masters</b>{kinds.map(k=><button key={k} onClick={()=>changeKind(k)}>{labels[k]}</button>)}</>:<><b>Configure</b><label><input type="checkbox" checked={showOpening} onChange={e=>setShowOpening(e.target.checked)}/> Show opening balance</label><label><input type="checkbox" checked={advanced} onChange={e=>setAdvanced(e.target.checked)}/> Show additional item details</label><button onClick={()=>setConfigure(false)}>Accept</button></>}
      <button onClick={()=>{setPicker(false);setConfigure(false);setHeaderMenu(null);}}>Close</button></div></div>}
  </div>;
}
