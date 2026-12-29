import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FinanceGroup } from './FinanceMasters';
import './prime-chart-list.css';

type Ledger = { key: string; name: string; groupId: number | null; balance: string };
type Line = { key: string; name: string; groupId: number | null; depth: number; group: boolean; balance?: string; heading?: boolean };

// Standard groups in older books may have no stored parent. Use the standard
// chart hierarchy for display without changing the accounting records.
const standardParents: Record<string,string> = {
  'Current Assets':'Assets', 'Fixed Assets':'Assets', 'Investments':'Assets',
  'Misc. Expenses (ASSET)':'Assets', 'Bank Accounts':'Current Assets',
  'Cash-in-Hand':'Current Assets', 'Deposits (Asset)':'Current Assets',
  'Loans & Advances (Asset)':'Current Assets', 'Stock-in-Hand':'Current Assets',
  'Sundry Debtors':'Current Assets', 'Opening Stock':'Stock-in-Hand',
  'Closing Stock':'Stock-in-Hand', 'Finished Goods':'Stock-in-Hand',
  'Branch / Divisions':'Liabilities', 'Capital Account':'Liabilities',
  'Reserves & Surplus':'Capital Account', 'Current Liabilities':'Liabilities',
  'Duties & Taxes':'Current Liabilities', 'Provisions':'Current Liabilities',
  'Sundry Creditors':'Current Liabilities', 'Loans (Liability)':'Liabilities',
  'Bank OCC A/c':'Loans (Liability)', 'Bank OD A/c':'Loans (Liability)',
  'Secured Loans':'Loans (Liability)', 'Unsecured Loans':'Loans (Liability)',
  'Suspense A/c':'Liabilities', 'Direct Expenses':'Expenses',
  'Indirect Expenses':'Expenses', 'Purchase Accounts':'Expenses',
  'Purchase Expenses':'Expenses', 'Sales Accounts':'Income',
  'Direct Incomes':'Income', 'Indirect Incomes':'Income',
  'Admin & Operation Expenses':'Indirect Expenses', 'Employment Expenses':'Indirect Expenses',
  'Finance Expenses':'Indirect Expenses', 'Fuel Expense':'Indirect Expenses',
  'Pex':'Indirect Expenses', 'Remuneration':'Indirect Expenses',
  'Salary Account':'Indirect Expenses', 'Staff Welfare':'Indirect Expenses',
  'Vehicle Maintenance':'Indirect Expenses',
};

export function PrimeChartList({ company, startDate, groups, ledgers, initialView, canEdit, onEdit, onCreate, onClose, onCompany, onGoTo, onOther }: {
  company: string; startDate: string; groups: FinanceGroup[]; ledgers: Ledger[];
  initialView: 'groups' | 'ledgers'; canEdit: boolean;
  onEdit: (key: string) => void; onCreate: (view: 'groups' | 'ledgers') => void;
  onClose: () => void; onCompany: () => void; onGoTo: () => void;
  onOther: () => void;
}) {
  const [view, setView] = useState<'groups' | 'ledgers'>('groups');
  const [under, setUnder] = useState('');
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [groupPicker, setGroupPicker] = useState(false);
  const [selected, setSelected] = useState('');
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [configureOpen,setConfigureOpen]=useState(false);
  const [showBalance,setShowBalance]=useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const groupRef = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    setView('groups'); setUnder(''); setQuery(''); setSelected(''); setMarked(new Set());
    setFilterOpen(false); setGroupPicker(false);
  }, [initialView]);
  const groupMap = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups]);
  const displayParent = (g: FinanceGroup) => g.parent_id ??
    groups.find(p => p.name === standardParents[g.name] && p.id !== g.id)?.id ?? null;
  const belongs = (id: number | null, parent: number) => {
    const seen = new Set<number>();
    while (id !== null && !seen.has(id)) {
      if (id === parent) return true;
      seen.add(id);
      const group = groupMap.get(id);
      id = group ? displayParent(group) : null;
    }
    return false;
  };
  const groupName = (id: number | null) => id === null ? '♦ Primary' : groupMap.get(id)?.name ?? '♦ Primary';
  const matches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
  const lines: Line[] = [];
  if (view === 'ledgers') {
    for (const l of [...ledgers].sort((a,b) => a.name.localeCompare(b.name))) {
      if (matches(l.name) && (!under || belongs(l.groupId, Number(under))))
        lines.push({ ...l, group: false, depth: 0 });
    }
  } else {
    const visited = new Set<number>();
    const roots = groups.filter(g => displayParent(g) === null || !groupMap.has(displayParent(g)!));
    const showLedgers = initialView === 'ledgers';
    const walk = (g: FinanceGroup, depth: number) => {
      if (visited.has(g.id)) return;
      if (under && !belongs(g.id,Number(under)) && !belongs(Number(under),g.id)) return;
      visited.add(g.id);
      if (showLedgers && depth === 0 && ['Assets','Liabilities','Expenses','Income','Equity'].includes(g.name)) {
        for (const child of groups.filter(x => displayParent(x) === g.id).sort((a,b)=>a.name.localeCompare(b.name))) walk(child, 0);
        for (const l of ledgers.filter(l=>l.groupId===g.id && matches(l.name)).sort((a,b)=>a.name.localeCompare(b.name)))
          lines.push({ ...l, group: false, depth: 1 });
        return;
      }
      if (!query || matches(g.name) || (showLedgers && ledgers.some(l => belongs(l.groupId, g.id) && matches(l.name))) || groups.some(child => belongs(child.id, g.id) && matches(child.name))) {
        lines.push({ key: 'group:' + g.id, name: g.name, groupId: g.id, group: true, depth });
        for (const child of groups.filter(x => displayParent(x) === g.id).sort((a,b) => a.name.localeCompare(b.name))) walk(child, depth + 1);
        for (const l of ledgers.filter(l => showLedgers && l.groupId === g.id && matches(l.name)).sort((a,b) => a.name.localeCompare(b.name)))
          lines.push({ ...l, group: false, depth: depth + 1 });
      }
    };
    if (showLedgers) {
      for (const [label, kinds] of [['Assets',['asset']], ['Liabilities',['liability','equity']], ['Expenses',['expense']], ['Income',['income']]] as const) {
        const sectionRoots = roots.filter(g => (kinds as readonly string[]).includes(g.kind)).sort((a,b)=>a.name.localeCompare(b.name));
        const start = lines.length;
        for (const g of sectionRoots) walk(g, 0);
        if (lines.length > start) lines.splice(start, 0, {key:'heading:'+label, name:label, groupId:null, group:false, depth:0, heading:true});
      }
    } else {
      for (const g of roots.sort((a,b)=>a.name.localeCompare(b.name))) walk(g, 0);
    }
    for (const l of ledgers.filter(l => showLedgers && l.groupId === null && !under && matches(l.name)).sort((a,b) => a.name.localeCompare(b.name)))
      lines.push({ ...l, group: false, depth: 0 });
  }
  const selectable = lines.filter(l => !l.heading);
  const active = selectable.find(l => l.key === selected) ?? selectable[0];
  const toggle = () => { setView(v => v === 'ledgers' ? 'groups' : 'ledgers'); setSelected(''); setMarked(new Set()); };
  const alter = () => { if (active && canEdit) onEdit(active.key); };
  const create = () => { if (canEdit) onCreate(initialView); };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (configureOpen) {
        if(e.key==='Escape'||e.key==='F12'){e.preventDefault();e.stopImmediatePropagation();setConfigureOpen(false);}
        else if(/^F\d+$/.test(e.key)){e.preventDefault();e.stopImmediatePropagation();}
        return;
      }
      if(document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (e.key === 'F5' && initialView==='ledgers' && !e.altKey && !e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation(); toggle(); return; }
      if (e.key === 'F4' && view==='ledgers' && !e.altKey && !e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation(); setGroupPicker(true); setTimeout(()=>groupRef.current?.focus(),0); return; }
      if (e.key === 'F10' && !e.altKey && !e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation(); onOther(); return; }
      if (e.key === 'Escape' && (filterOpen || groupPicker)) {
        e.preventDefault(); e.stopImmediatePropagation(); setFilterOpen(false); setGroupPicker(false); setQuery(''); return;
      }
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onClose(); return; }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (!['arrowdown','arrowup','home','end','enter',' ','c','f','q','k','g','p','v','f12'].includes(key)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (key === 'enter') alter();
      else if (key === 'c') create();
      else if (key === 'f') { setFilterOpen(true); setTimeout(()=>filterRef.current?.focus(),0); }
      else if (key === 'q') onClose();
      else if (key === 'k') onCompany();
      else if (key === 'g') onGoTo();
      else if (key === 'p') window.print();
      else if (key === 'v') onOther();
      else if (key === 'f12') setConfigureOpen(true);
      else if (key === ' ' && active) setMarked(old => { const next = new Set(old); if(next.has(active.key)) next.delete(active.key); else next.add(active.key); return next; });
      else if (['arrowdown','arrowup','home','end'].includes(key)) {
        const i = selectable.findIndex(l => l.key === active?.key);
        const next = key === 'home' ? 0 : key === 'end' ? selectable.length-1 : Math.max(0,Math.min(selectable.length-1,i+(key==='arrowdown'?1:-1)));
        const target = selectable[next];
        if (target) { setSelected(target.key); document.getElementById('chart-line-'+target.key)?.scrollIntoView({block:'nearest'}); }
      }
    };
    window.addEventListener('keydown',handler,true);
    return () => window.removeEventListener('keydown',handler,true);
  });
  const date = new Date(startDate+'T12:00:00');
  const dateLabel = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'}).replaceAll(' ','-');
  const balance = (raw?: string) => {
    const n = Number(raw || 0);
    return n ? Math.abs(n).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(n<0?'Cr':'Dr') : '';
  };
  return createPortal(<div className="prime-chart-screen" role="region" aria-label="Chart of Accounts">
    <header className="pc-header">
      <div className="pc-brand">NavaPack <small>Accounting</small></div>
      <button onClick={()=>{setFilterOpen(true);setTimeout(()=>filterRef.current?.focus(),0);}}>Find ledgers and groups</button>
      <nav><button onClick={onCompany}>K: Company</button><button onClick={onGoTo}>G: Go To</button><button onClick={()=>window.print()}>P: Print</button><button onClick={onOther}>V: Other Masters</button></nav>
    </header>
    <div className="pc-title"><strong>Chart of Accounts</strong><span>{company}</span><button onClick={onClose} aria-label="Close chart">×</button></div>
    <div className="pc-body">
      <main className="pc-main" ref={listRef}>
        <div className="pc-list-title"><strong>List of {initialView==='groups'?'Groups':'Ledgers'}</strong><b>For {dateLabel}</b></div>
        {view === 'ledgers' && <div className="pc-under">Under Group <span>:</span> <button onClick={()=>{setGroupPicker(v=>!v);setTimeout(()=>groupRef.current?.focus(),0);}}>♦ {under ? groupName(Number(under)) : 'All Items'}</button></div>}
        {groupPicker && <div className="pc-input-line"><label>Under Group <select ref={groupRef} value={under} onChange={e=>{setUnder(e.target.value);setSelected('');}}><option value="">All Items</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><button onClick={()=>setGroupPicker(false)}>Done</button></div>}
        {filterOpen && <div className="pc-input-line"><label>Filter <input ref={filterRef} value={query} onChange={e=>setQuery(e.target.value)}/></label><button onClick={()=>{setFilterOpen(false);setQuery('');}}>Clear</button><button onClick={()=>setFilterOpen(false)}>Done</button></div>}
        {view === 'ledgers' && <div className={'pc-columns pc-column-head'+(!showBalance?' pc-no-balance':'')}><span>Sl. No.</span><span>Name of Ledger</span><span>Under</span>{showBalance&&<span>Opening Balance</span>}</div>}
        <div className="pc-lines">
          {lines.map((line,index)=><div id={'chart-line-'+line.key} key={line.key} role="option" aria-selected={marked.has(line.key)}
            className={(view==='ledgers' ? 'pc-columns pc-ledger-line'+(!showBalance?' pc-no-balance':'')+(active?.key===line.key?' pc-active':'') : 'pc-tree-line'+(line.heading?' pc-root':'')+(active?.key===line.key?' pc-active':''))+(marked.has(line.key)?' pc-marked':'')}
            style={view==='groups'?{paddingLeft:line.depth*12+3}:undefined}
            onClick={()=>{if(!line.heading)setSelected(line.key);}} onDoubleClick={()=>{if(!line.heading&&canEdit)onEdit(line.key);}}>
            {view==='ledgers' ? <><span>{index+1}</span><span>{marked.has(line.key)?'✓ ':''}{line.name}</span><span>{groupName(line.groupId)}</span>{showBalance&&<span>{balance(line.balance)}</span>}</> :
              <span className={line.heading?'':line.group?'pc-group-name':'pc-ledger-name'}>{marked.has(line.key)?'✓ ':''}{line.name}</span>}
          </div>)}
          {!lines.length && <p className="pc-empty">No matching {initialView}.</p>}
        </div>
        {view==='groups' && <div className="pc-count">{lines.filter(l=>l.group).length} Group(s){initialView==='ledgers'&&<> and {lines.filter(l=>!l.group&&!l.heading).length} Ledger(s)</>}</div>}
      </main>
      <aside className="pc-side">
        <button onClick={onCompany}>F3 <span>Company</span></button>
        <button disabled={view!=='ledgers'} onClick={()=>{setGroupPicker(true);setTimeout(()=>groupRef.current?.focus(),0);}}>F4 <span>{view==='ledgers'?'Group':''}</span></button>
        {initialView==='ledgers'&&<button className="pc-gap" onClick={toggle}>F5 <span>{view==='ledgers'?'Group View':'Ledger View'}</span></button>}
        <button onClick={onOther}>F10 <span>Other Masters</span></button>
        <button className="pc-gap" onClick={()=>{setFilterOpen(true);setTimeout(()=>filterRef.current?.focus(),0);}}>F <span>Apply Filter</span></button>
        <button className="pc-side-bottom" onClick={()=>setConfigureOpen(true)}>F12 <span>Configure</span></button>
      </aside>
    </div>
    <footer className="pc-footer">
      <button onClick={onClose}>Q: Quit</button><button onClick={alter} disabled={!canEdit||!active}>Enter: Alter</button>
      <button onClick={()=>{if(active)setMarked(old=>{const next=new Set(old);if(next.has(active.key))next.delete(active.key);else next.add(active.key);return next;});}}>Space: Select</button>
      <button onClick={create} disabled={!canEdit}>C: Create Master</button>
      {marked.size>0&&<button onClick={()=>setMarked(new Set())}>Clear selection ({marked.size})</button>}
    </footer>
    {configureOpen&&<div className="pc-menu-shade"><div className="pc-create-menu" role="dialog" aria-label="Chart configuration" aria-modal="true">
      <strong>Configure Chart of Accounts</strong><label><input type="checkbox" checked={showBalance} onChange={e=>setShowBalance(e.target.checked)}/> Show opening balance</label>
      <button onClick={()=>setConfigureOpen(false)}>Accept</button>
    </div></div>}
  </div>,document.body);
}
