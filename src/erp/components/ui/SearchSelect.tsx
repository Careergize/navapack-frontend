import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

export interface SearchOption { id: string; name: string; detail?: string }
interface Props {
  matchesOption?: (option: SearchOption, query: string) => boolean;
  label: string; value: string; options: SearchOption[]; error?: string; inputId?: string;
  onChange: (value: string) => void; onSelect: (option: SearchOption) => void;
  onAdvance?: () => void;
  onBack?: () => void;
  onEmptyEnter?: () => void;
  onCreate?: () => void;
  createFirst?: boolean;
  advanceOnSelect?: boolean;
  panelMode?: 'dropdown' | 'accounting';
}
export const ENTRY_INPUT = 'block w-full rounded-card border border-gray-200 px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none focus:ring-1 focus:ring-navy';
export function SearchSelect({ label, value, options, matchesOption, error, inputId, onChange, onSelect, onAdvance, onBack, onEmptyEnter, onCreate, createFirst = false, advanceOnSelect = false, panelMode = 'dropdown' }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 260, maxHeight: 224 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [searching, setSearching] = useState(false);
  const [navigated, setNavigated] = useState(false);
  const normalizeSearch = (text: string) => text.toLowerCase().replace(/\s+/g, '');
  const matches = options.filter(option => !searching || (matchesOption
    ? matchesOption(option, value)
    : normalizeSearch(`${option.name} ${option.detail ?? ''}`).includes(normalizeSearch(value))));
  useLayoutEffect(() => {
    if (!open) return;
    const positionPanel = () => {
      const rect = input.current?.getBoundingClientRect();
      if (!rect) return;
      if (panelMode==='accounting' && input.current?.closest('.prime-master-screen')) {
        const width=Math.min(300,window.innerWidth-16),top=100;
        const dialog=input.current.closest('.prime-master-screen') as HTMLElement;
        const side=parseFloat(getComputedStyle(dialog).getPropertyValue('--master-side')) || 160;
        setPosition({left:Math.max(8,window.innerWidth-side-width),top,width,maxHeight:Math.max(120,window.innerHeight-top-30)});
        return;
      }
      const workspace=input.current?.closest('#finance-workspace');
      if(panelMode==='accounting'&&workspace&&window.innerWidth>680){
        const bounds=workspace.getBoundingClientRect(),rail=parseFloat(getComputedStyle(workspace).paddingRight)||158;
        const width=Math.min(300,window.innerWidth-16),top=Math.max(0,bounds.top+90);
        setPosition({left:Math.max(8,Math.min(bounds.right-rail-width,window.innerWidth-width-8)),top,width,maxHeight:Math.max(180,window.innerHeight-top-30)});
        return;
      }
      const below = window.innerHeight - rect.bottom - 12;
      const height = Math.min(224, Math.max(100, below >= 160 ? below : rect.top - 12));
      const width = Math.min(Math.max(rect.width, 260), window.innerWidth - 16);
      setPosition({ left: Math.min(rect.left, window.innerWidth - width - 8), top: below >= 160 ? rect.bottom + 4 : Math.max(8, rect.top - height - 4), width, maxHeight: height });
    };
    positionPanel();
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', positionPanel, true);
    return () => { window.removeEventListener('resize', positionPanel); window.removeEventListener('scroll', positionPanel, true); };
  }, [open,panelMode]);
  const createOffset = onCreate && createFirst ? 1 : 0;
  const highlighted = Math.min(active, matches.length + createOffset - 1);
  useLayoutEffect(() => {
    const panel=list.current, selected=panel?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!panel || !selected) return;
    const top=selected.offsetTop, bottom=top+selected.offsetHeight;
    if (top < panel.scrollTop+24) panel.scrollTop=Math.max(0,top-24);
    else if (bottom > panel.scrollTop+panel.clientHeight) panel.scrollTop=bottom-panel.clientHeight;
  }, [open, highlighted]);
  const choose = (option: SearchOption) => { onSelect(option); setOpen(false); setSearching(false); };
  const keydown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.altKey && event.key.toLowerCase() === 'c' && onCreate) {
      event.preventDefault(); setOpen(false); onCreate(); return;
    }
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
    else if(event.key==='Escape'&&onBack){event.preventDefault();event.stopPropagation();onBack();}
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); setOpen(true); setNavigated(true);
      setActive(current => Math.max(0, Math.min(matches.length + createOffset - 1, current + (event.key === 'ArrowDown' ? 1 : -1))));
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (onEmptyEnter && !value && !searching && !navigated) { setOpen(false); onEmptyEnter(); return; }
      if (open && createOffset && highlighted === 0) { setOpen(false); onCreate?.(); }
      else if (open && matches[highlighted - createOffset]) { choose(matches[highlighted - createOffset]); onAdvance?.(); }
      else if (!open && value && options.some(option => option.name === value)) onAdvance?.();
      else setOpen(true);
    }
  };
  return <div className="relative min-w-[220px]">
    <input ref={input} id={inputId} aria-label={label} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={open && highlighted >= 0 ? `${id}-${highlighted}` : undefined} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
      autoComplete="off" value={value} onFocus={() => { const index=options.findIndex(option => option.name === value);setOpen(true); setSearching(false); setNavigated(false); setActive(index<0?createOffset:index+createOffset); }} onBlur={() => setOpen(false)}
      onChange={event => { onChange(event.target.value); setSearching(true); setNavigated(false); setOpen(true); setActive(createOffset); }} onKeyDown={keydown} className={ENTRY_INPUT} />
    {open && createPortal(<ul ref={list} id={`${id}-list`} role="listbox" aria-label={`${label} choices`} style={panelMode==='accounting'?{...position,height:position.maxHeight}:position} className={panelMode==='accounting'?('prime-accounting-picker'+(onCreate?' prime-voucher-picker':'')):'fixed z-[60] overflow-auto rounded-card border border-gray-200 bg-white shadow-lg'}>
      {panelMode==='accounting'&&<li role="presentation" className="prime-picker-heading">{label.toLowerCase().includes('stock')?'List of Stock Items':label.toLowerCase().includes('group')?'List of Groups':'List of Ledger Accounts'}</li>}
      {onCreate&&<li role={createFirst?'option':'presentation'} id={createFirst?`${id}-0`:undefined} aria-selected={createFirst?highlighted===0:undefined} className={'prime-picker-create'+(createFirst&&highlighted===0?' prime-picker-active':'')} onMouseDown={event=>event.preventDefault()}>
        <button type="button" onClick={()=>{setOpen(false);onCreate();}}>Create</button></li>}
      {matches.length ? matches.map((option, index) => <li key={option.id} id={`${id}-${index+createOffset}`} role="option" aria-selected={index+createOffset === highlighted} onMouseDown={event => event.preventDefault()} onClick={() => {choose(option);if(advanceOnSelect)onAdvance?.();}} className={`cursor-pointer px-3 py-2 text-sm ${index+createOffset === highlighted ? 'bg-sky-50 text-navy' : 'text-gray-700 hover:bg-gray-50'}`}><span className="block whitespace-normal break-words font-medium">{option.name}</span>{option.detail && <span className="mt-0.5 block whitespace-normal break-words text-xs text-gray-500">{option.detail}</span>}</li>) : <li className="px-3 py-3 text-sm text-gray-500">No matching results</li>}
    </ul>, input.current?.closest('dialog') ?? document.body)}
    {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
  </div>;
}
