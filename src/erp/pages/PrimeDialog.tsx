import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export function PrimeDialog({title,onClose,busy=false,children,screenCompany,compact=false,focusFirstField=false}:{title:string;onClose:()=>void;busy?:boolean;children:ReactNode;screenCompany?:string;compact?:boolean;focusFirstField?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null),id=useId();
  const [dirty,setDirty]=useState(false),[quitting,setQuitting]=useState(false);
  const requestClose=()=>{
    if(busy)return;
    const name=ref.current?.querySelector<HTMLInputElement>('form input');
    if(screenCompany!==undefined&&dirty&&(name?.value||title.includes('Alteration')))setQuitting(true);
    else onClose();
  };
  useEffect(()=>{ref.current?.showModal();
    if(focusFirstField||screenCompany!==undefined)ref.current?.querySelector<HTMLElement>('input:not([type=hidden]):not([aria-hidden=true]),select,textarea')?.focus();
    return()=>ref.current?.close();},[focusFirstField,screenCompany]);
  return <dialog ref={ref} className={'prime-editor-dialog'+(compact?' prime-compact':'')+(screenCompany!==undefined?' prime-master-screen':'')+(screenCompany!==undefined&&title.startsWith('Group ')?' prime-master-group':'')+(screenCompany!==undefined&&title.startsWith('Ledger ')?' prime-master-ledger':'')} aria-labelledby={id}
    onChangeCapture={event=>{if((event.target as HTMLElement).closest('dialog')===ref.current)setDirty(true);}}
    onClickCapture={event=>{const target=event.target as HTMLElement;if(target.closest('dialog')===ref.current&&target.closest('[role=option]'))setDirty(true);}}
    onKeyDown={event=>{if(!quitting||(event.target as HTMLElement).closest('dialog')!==ref.current)return;
      if(event.key.toLowerCase()==='y'){event.preventDefault();event.stopPropagation();onClose();}
      if(event.key.toLowerCase()==='n'||event.key==='Escape'){event.preventDefault();event.stopPropagation();setQuitting(false);}
    }} onCancel={event=>{if(event.target!==ref.current)return;event.preventDefault();if(quitting)setQuitting(false);else requestClose();}}>
    {screenCompany!==undefined&&<div className="prime-master-brand"><strong>NavaPack</strong><span>Accounting</span></div>}
    <header><h2 id={id}>{title}</h2>{screenCompany!==undefined&&<span>{screenCompany}</span>}<button type="button" disabled={busy} onClick={requestClose}>{screenCompany!==undefined?'×':'Esc: Close'}</button></header>
    <div className="prime-editor-content">{children}</div>
    {screenCompany!==undefined&&<aside className="prime-master-actions"><button onClick={requestClose} disabled={busy}>Esc: Quit</button><button onClick={()=>ref.current?.querySelector('form')?.requestSubmit()} disabled={busy}>A: Accept</button></aside>}
    {quitting&&<div className="prime-master-confirm prime-master-quit" role="alertdialog" aria-label="Quit master"><strong>Quit?</strong><div><button type="button" autoFocus onClick={onClose}>Yes</button> or <button type="button" onClick={()=>setQuitting(false)}>No</button></div></div>}
  </dialog>;
}
