import { DateInput } from '../../../components/DateInput';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { finishedGoodLabel, type FinishedGood } from '@erp/lib/finishedGoodsData';
import { today } from '@erp/lib/salesOrders';
import type { UnitRecord } from '@erp/lib/unitsApi';

const TEXT_FIELDS = [
  ['code', 'Product code'], ['size', 'Size'], ['customer', 'Customer / description'],
  ['grade', 'Grade / colour'], ['finish', 'Finish'], ['stage', 'Current stage'],
] as const;

export type WipDetails = Record<typeof TEXT_FIELDS[number][0], string> & {
  group: string; unit: string; date: string; remarks: string; finishedProductId: string;
};

export function newWipDetails(): WipDetails {
  return { code: '', size: '', customer: '', group: 'Virgin', grade: '', finish: '',
    unit: 'kg', stage: 'In progress', date: today(), remarks: '', finishedProductId: '' };
}

export function WipProductFields<T extends WipDetails>({ value, onChange, finishedProducts, units, locked = false }: {
  value: T; onChange: (value: T) => void; finishedProducts: FinishedGood[]; units: UnitRecord[]; locked?: boolean;
}) {
  return <>
    {TEXT_FIELDS.map(([key, label]) => <label key={key}>{label}<input className={ENTRY_INPUT} maxLength={200}
      required={key === 'code' || key === 'stage'} value={value[key]}
      onChange={event => onChange({ ...value, [key]: event.target.value })} /></label>)}
    <label>Unit<select className={ENTRY_INPUT} required disabled={locked} value={value.unit}
      onChange={event => onChange({ ...value, unit: event.target.value })}>
      <option value="">Select unit</option>
      {value.unit && !units.some(unit => unit.code === value.unit) && <option value={value.unit}>{value.unit}</option>}
      {units.map(unit => <option key={unit.id} value={unit.code}>{unit.name} ({unit.code})</option>)}
    </select></label>
    <label>Material group<select className={ENTRY_INPUT} value={value.group} onChange={event => onChange({ ...value, group: event.target.value })}>
      <option>Virgin</option><option>Reprocessed</option>
    </select></label>
    <label>Date<DateInput required className={ENTRY_INPUT} value={value.date} onValueChange={date => onChange({ ...value, date })} /></label>
    <label>Finished product<select className={ENTRY_INPUT} value={value.finishedProductId} disabled={locked}
      onChange={event => onChange({ ...value, finishedProductId: event.target.value })}>
      <option value="">Assign later</option>
      {finishedProducts.map(product => <option key={product.id} value={product.id}>{finishedGoodLabel(product)}</option>)}
    </select></label>
    <label className="sm:col-span-2">Remarks<textarea maxLength={2000} className={ENTRY_INPUT} value={value.remarks}
      onChange={event => onChange({ ...value, remarks: event.target.value })} /></label>
  </>;
}
