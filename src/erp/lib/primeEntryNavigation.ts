export function advancePrimeField(current: HTMLElement) {
  const form=current.closest('form');
  if(!form)return;
  const fields=Array.from(form.querySelectorAll<HTMLElement>('input:not([type=hidden]),select,textarea,button[type=submit]'))
    .filter(element=>!element.matches(':disabled,[readonly],[aria-hidden=true]')&&element.getClientRects().length>0);
  const index=fields.indexOf(current);
  if(index>=0)fields[index+1]?.focus();
}
