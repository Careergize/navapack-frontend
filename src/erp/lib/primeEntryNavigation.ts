function primeFields(current: HTMLElement) {
  const form=current.closest('form');
  if(!form)return [];
  const dialog=current.closest('dialog');
  return Array.from(form.querySelectorAll<HTMLElement>('input:not([type=hidden]),select,textarea,button[type=submit]'))
    .filter(element=>element.closest('dialog')===dialog&&!element.matches(':disabled,[readonly],[aria-hidden=true],[tabindex="-1"],[data-prime-skip]')&&element.getClientRects().length>0);
}

export function advancePrimeField(current: HTMLElement) {
  const fields=primeFields(current);
  const index=fields.indexOf(current);
  if(index>=0&&fields[index+1]){fields[index+1].focus();return true;}
  return false;
}

export function retreatPrimeField(current: HTMLElement) {
  const fields=primeFields(current);
  const index=fields.indexOf(current);
  if(index>0){fields[index-1].focus();return true;}
  return false;
}
