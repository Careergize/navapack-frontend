export type FilterField = 'Any Field' | 'Particulars' | 'Voucher Type' | 'Voucher Number' | 'Narration' | 'Amount' | 'Date';
export type FilterCondition = 'Default' | 'Contains' | 'Equals' | 'Does not contain' | 'Greater than' | 'Less than';
export type FilterRow = { field: FilterField; condition: FilterCondition; value: string };
export type FilterMode = 'Basic' | 'Multi' | 'Advanced';
export type DayFilter = { mode: FilterMode; rows: FilterRow[] };
export const blankFilter = (): DayFilter => ({mode:'Basic',rows:[{field:'Any Field',condition:'Default',value:''}]});
const fields: FilterField[] = ['Any Field','Particulars','Voucher Type','Voucher Number','Narration','Amount','Date'];
const conditions: FilterCondition[] = ['Default','Contains','Equals','Does not contain','Greater than','Less than'];
export function matchesFilter(filter: DayFilter, values: Record<FilterField,string>): boolean {
  const checks=filter.rows.filter(r=>r.value.trim()).map(r=>{
    const a=values[r.field].toLowerCase(), b=r.value.trim().toLowerCase();
    if(r.condition==='Equals')return a===b;
    if(r.condition==='Does not contain')return !a.includes(b);
    if(r.condition==='Greater than'||r.condition==='Less than'){
      const x=Number(a),y=Number(b);
      if(!Number.isFinite(x)||!Number.isFinite(y))return false;
      return r.condition==='Greater than'?x>y:x<y;
    }
    return a.includes(b);
  });
  return !checks.length || (filter.mode==='Advanced'?checks.some(Boolean):checks.every(Boolean));
}
export function DayFilterEditor({value,onChange,onApply,onClose}:{
  value:DayFilter;onChange:(v:DayFilter)=>void;onApply:()=>void;onClose:()=>void;
}){
  const update=(index:number,patch:Partial<FilterRow>)=>onChange({...value,rows:value.rows.map((r,i)=>i===index?{...r,...patch}:r)});
  const changeMode=(mode:FilterMode)=>onChange({mode,rows:mode==='Basic'?[value.rows[0]]:value.rows});
  return <form onSubmit={e=>{e.preventDefault();onApply();}}>
    <h2>{value.mode==='Basic'?'Basic Filter':value.mode==='Multi'?'Multi-Filter':'Advanced Filter'}</h2>
    <div className="pd-filter-modes">{(['Basic','Multi','Advanced'] as FilterMode[]).map((m,i)=><button type="button" key={m} onClick={()=>changeMode(m)} aria-pressed={value.mode===m}>F{i+5}: {m} Filter</button>)}</div>
    <p>Apply Filter on: <b>Voucher</b></p>
    {value.rows.map((r,i)=><div className="pd-filter-row" key={i}>
      {value.mode!=='Basic'&&<><label>Field<select value={r.field} onChange={e=>update(i,{field:e.target.value as FilterField})}>{fields.map(f=><option key={f}>{f}</option>)}</select></label>
      <label>Condition<select value={r.condition} onChange={e=>update(i,{condition:e.target.value as FilterCondition})}>{conditions.map(c=><option key={c}>{c}</option>)}</select></label></>}
      <label>Look for<input autoFocus={i===0} value={r.value} onChange={e=>update(i,{value:e.target.value})}/></label>
      {value.mode!=='Basic'&&value.rows.length>1&&<button type="button" onClick={()=>onChange({...value,rows:value.rows.filter((_,n)=>n!==i)})}>Remove</button>}
    </div>)}
    {value.mode!=='Basic'&&<button type="button" onClick={()=>onChange({...value,rows:[...value.rows,{field:'Any Field',condition:'Default',value:''}]})}>Add row</button>}
    {value.mode==='Advanced'&&<p>Matches any filter row.</p>}
    {value.mode==='Multi'&&<p>Matches all filter rows.</p>}
    <div><button type="submit">Accept</button><button type="button" onClick={onClose}>Cancel</button></div>
  </form>;
}
