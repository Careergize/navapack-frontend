import { useEffect, useId, useRef, type ReactNode } from 'react';

export function PrimeDialog({title,onClose,busy=false,children,screenCompany,compact=false,focusFirstField=false}:{title:string;onClose:()=>void;busy?:boolean;children:ReactNode;screenCompany?:string;compact?:boolean;focusFirstField?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null),id=useId();
  useEffect(()=>{ref.current?.showModal();
    if(focusFirstField)ref.current?.querySelector<HTMLElement>('input:not([type=hidden]):not([aria-hidden=true]),select,textarea')?.focus();
    return()=>ref.current?.close();},[focusFirstField]);
  return <dialog ref={ref} className={'prime-editor-dialog'+(compact?' prime-compact':'')+(screenCompany!==undefined?' prime-master-screen':'')+(screenCompany!==undefined&&title.startsWith('Group ')?' prime-master-group':'')} aria-labelledby={id} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
    {screenCompany!==undefined&&<div className="prime-master-brand"><strong>NavaPack</strong><span>Accounting</span></div>}
    <header><h2 id={id}>{title}</h2>{screenCompany!==undefined&&<span>{screenCompany}</span>}<button type="button" disabled={busy} onClick={onClose}>{screenCompany!==undefined?'×':'Esc: Close'}</button></header>
    <div className="prime-editor-content">{children}</div>
    {screenCompany!==undefined&&<aside className="prime-master-actions"><button onClick={onClose} disabled={busy}>Esc: Quit</button><button onClick={()=>ref.current?.querySelector('form')?.requestSubmit()} disabled={busy}>A: Accept</button></aside>}
  </dialog>;
}
