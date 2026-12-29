import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { PRIME_GATEWAY, gatewayItems, gatewayShortcut } from '@erp/lib/primeNavigation';

export function PrimeGateway({company,currency,start,end,onOpen,onVoucher,onMaster,lastEntry}:{company:string;currency:string;start:string;end:string;onOpen:(section:string,report?:string)=>void;onVoucher:(kind:string)=>void;onMaster?:(intent:string)=>void;lastEntry?:string}) {
  const [selected,setSelected]=useState('Vouchers');
  const menu=useRef<HTMLDivElement>(null);
  const open=(item:typeof gatewayItems[number])=>{
    setSelected(item.label);
    if(['Create','Alter','Chart'].includes(item.section)&&onMaster)onMaster(item.section);
    else if(item.section==='Transactions')onVoucher('payment');
    else onOpen(item.section,'report' in item?item.report:undefined);
  };
  useEffect(()=>{
    const handler=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement||event.target instanceof HTMLTextAreaElement||document.querySelector('dialog[open]'))return;
      const index=gatewayItems.findIndex(item=>item.label===selected);
      if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
        event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?gatewayItems.length-1:(index+(event.key==='ArrowDown'?1:-1)+gatewayItems.length)%gatewayItems.length;
        const item=gatewayItems[next];setSelected(item.label);menu.current?.querySelector<HTMLButtonElement>(`[data-gateway-index="${next}"]`)?.focus();
      } else {const item=gatewayShortcut(event.key);if(item){event.preventDefault();open(item);}}
    };
    window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);
  },[selected,onOpen,onVoucher,onMaster]);
  return <section className="gold-gateway prime-gateway" aria-label="Gateway of AccountERP">
    <div className="prime-company-panel"><div className="prime-period"><div><span>CURRENT PERIOD</span><strong>{formatDisplayDate(start)} to {formatDisplayDate(end)}</strong></div><div><span>CURRENT DATE</span><strong>{formatDisplayDate(end)}</strong></div></div>
      <div className="prime-company-columns"><span>NAME OF COMPANY</span><span>DATE OF LAST ENTRY</span></div><div className="prime-active-company"><strong>{company}</strong><strong>{lastEntry?formatDisplayDate(lastEntry):'No Vouchers Entered'}</strong></div><p className="prime-base-currency">Base currency: {currency}</p>
    </div>
    <div className="prime-menu-area"><div ref={menu} className="prime-gateway-menu" role="menu" aria-label="Gateway commands"><h2>Gateway of AccountERP</h2>{PRIME_GATEWAY.map(group=><section key={group.heading}><h3>{group.heading}</h3>{group.items.map(item=><button type="button" role="menuitem" data-gateway={item.section} data-gateway-index={gatewayItems.indexOf(item)} key={item.label} tabIndex={selected===item.label?0:-1} aria-keyshortcuts={item.key} className={selected===item.label?'prime-selected':''} onFocus={()=>setSelected(item.label)} onPointerMove={event=>{if(event.pointerType==='mouse'&&(event.movementX||event.movementY))event.currentTarget.focus({preventScroll:true});}} onClick={()=>open(item)}>{item.label}</button>)}</section>)}<Link className="prime-quit" to="/">Return to NavaPack ERP</Link></div></div>
  </section>;
}
