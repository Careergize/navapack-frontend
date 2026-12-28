import { useEffect, useId, useRef, type ReactNode } from 'react';

export function PrimeDialog({title,onClose,busy=false,children}:{title:string;onClose:()=>void;busy?:boolean;children:ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null),id=useId();
  useEffect(()=>{ref.current?.showModal();return()=>ref.current?.close();},[]);
  return <dialog ref={ref} className="prime-editor-dialog" aria-labelledby={id} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}><header><h2 id={id}>{title}</h2><button type="button" disabled={busy} onClick={onClose}>Esc: Close</button></header><div>{children}</div></dialog>;
}
