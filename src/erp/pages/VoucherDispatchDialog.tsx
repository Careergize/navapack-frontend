import { useState } from 'react';
import { FormInput } from '../../components/DateInput';
import { retreatPrimeField, advancePrimeField } from '@erp/lib/primeEntryNavigation';
import { PrimeDialog } from './PrimeDialog';

const dispatchFields = [
  ['deliveryNote', 'Delivery Note No(s)'],
  ['dispatchDocument', 'Dispatch Doc No.'],
  ['dispatchedThrough', 'Dispatched through'],
  ['destination', 'Destination'],
  ['carrier', 'Carrier Name/Agent'],
  ['trackingNumber', 'Bill of Lading/LR-RR No.'],
  ['date', 'Date'],
  ['vehicle', 'Motor Vehicle No.'],
] as const;
const receiptFields = [
  ['receiptNote', 'Receipt Note No(s)'], ['receiptDate', 'Receipt Note Date'],
  ['receiptDocument', 'Receipt Doc No.'], ['dispatchedThrough', 'Dispatched through'],
  ['destination', 'Destination'], ['carrier', 'Carrier Name/Agent'],
  ['trackingNumber', 'Bill of Lading/LR-RR No.'], ['date', 'Date'], ['vehicle', 'Motor Vehicle No.'],
] as const;

const partyFields = [
  ['billingName', 'Buyer (Bill to)'], ['mailingName', 'Mailing Name'],
  ['address', 'Address'], ['state', 'State'], ['country', 'Country'],
] as const;

type DetailsProps = {
  value: Record<string,string>; onAccept: (value: Record<string,string>) => void; onBack: () => void;
};

export function VoucherDispatchDialog(props: DetailsProps) {
  return <VoucherFieldsDialog {...props} title="Dispatch Details" fields={dispatchFields}/>;
}

export function VoucherReceiptDialog(props: DetailsProps) {
  return <VoucherFieldsDialog {...props} title="Receipt Details" fields={receiptFields}/>;
}

export function VoucherPartyDialog({purchase=false,...props}: DetailsProps & {purchase?:boolean}) {
  const fields=purchase?([['billingName','Supplier (Bill from)'],...partyFields.slice(1)] as const):partyFields;
  return <VoucherFieldsDialog {...props} title="Party Details" fields={fields}/>;
}

function VoucherFieldsDialog({ value, onAccept, onBack, title, fields }: DetailsProps & {
  title: string; fields: readonly (readonly [string,string])[];
}) {
  const [draft,setDraft] = useState(value);
  const [quit,setQuit] = useState(false);
  return <PrimeDialog compact focusFirstField title={title} onClose={()=>setQuit(q=>!q)}>
    {quit ? <div role="alertdialog" aria-label={'Quit '+title}>
      <p>Quit?</p><button type="button" autoFocus onClick={onBack}>Yes</button>
      <button type="button" onClick={()=>setQuit(false)}>No</button>
    </div> : <div className="gold-voucher-detail-grid prime-voucher-fields-dialog"
      onKeyDown={e=>{
        if(!(e.target instanceof HTMLElement))return;
        if(e.key==='ArrowUp'&&retreatPrimeField(e.target)){e.preventDefault();return;}
        if(e.key==='Enter'&&!e.target.matches('button,textarea')){
          e.preventDefault();
          if(!advancePrimeField(e.target))onAccept(draft);
        }
      }}>
      {fields.map(([key,label],index)=><label key={key}>{label}
        <FormInput autoFocus={index===0} type={key==='date'||key==='receiptDate'?'date':'text'} value={draft[key]??''}
          onValueChange={text=>setDraft(d=>({...d,[key]:text}))}/>
      </label>)}
      <button type="button" onClick={()=>onAccept(draft)}>Accept details</button>
    </div>}
  </PrimeDialog>;
}
