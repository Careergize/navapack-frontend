import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import type { ClientJobDetails, ClientStageSettings } from '@erp/types';

type Field = Exclude<keyof ClientJobDetails, 'costingMixId' | 'costCurrency' | 'costBreakdown' | 'stageSettings'>;
const sections = {
  product: { title: 'Product identifiers', fields: [['itemCode', 'Item code'], ['batchLot', 'Batch / lot number']] },
  settings: { title: 'Production settings / process instructions', fields: [['sizeThickness', 'Size / thickness'], ['colour', 'Colour'], ['otherSettings', 'Temperature settings'], ['productionInstructions', 'Production instructions / technical specifications']] },
  handling: { title: 'Job handling & approval', fields: [['preparedBy', 'Prepared / handled by'], ['preparedDate', 'Prepared date'], ['checkedBy', 'Checked by'], ['checkedDate', 'Checked date']] },
  notes: { title: 'Dispatch instructions', fields: [['dispatchInstructions', 'Dispatch instructions']] },
} satisfies Record<string, { title: string; fields: [Field, string][] }>;

export function ManualJobSection({ section, details, onChange }: {
  section: keyof typeof sections; details: ClientJobDetails; onChange: (details: ClientJobDetails) => void;
}) {
  const { title, fields } = sections[section];
  return <fieldset className="space-y-3 rounded-card border border-gray-200 p-4">
    <legend className="px-2 font-semibold text-navy">{title}</legend>
    <div className="grid gap-3 sm:grid-cols-2">{fields.map(([key, label]) => <label key={key} className="text-sm">{label}
      {key.endsWith('Date') ? <input type="date" className={ENTRY_INPUT} value={details[key] ?? ''} onChange={e => onChange({ ...details, [key]: e.target.value })} /> :
        <input maxLength={2000} className={ENTRY_INPUT} value={details[key] ?? ''} onChange={e => onChange({ ...details, [key]: e.target.value })} />}
    </label>)}</div>
    {section === 'handling' && <p className="text-xs text-gray-600">Formal approval and its date are recorded when the authorized manager approves the card.</p>}
  </fieldset>;
}

export const stageDetailFields = [
  ['resinGrade', 'Material / resin grade'],
  ['additives', 'Additives / colour / masterbatch'],
  ['mixingRatio', 'Mixing ratio / formula'],
  ['mixingInstructions', 'Mixing instructions / remarks'],
  ['additionalNotes', 'Additional notes'],
  ['qualityCheck', 'Quality check'],
  ['inspectionInstructions', 'Inspection instructions'],
] as const;

export function StageDetailsFields({ value, onChange }: {
  value?: ClientStageSettings; onChange: (value: ClientStageSettings) => void;
}) {
  return <div className="grid gap-3 sm:grid-cols-2">{stageDetailFields.map(([key, label]) =>
    <label key={key} className="text-sm">{label}
      <textarea rows={2} maxLength={2000} className={ENTRY_INPUT} value={value?.[key] ?? ''}
        onChange={event => onChange({ ...value, [key]: event.target.value })} />
    </label>)}</div>;
}
