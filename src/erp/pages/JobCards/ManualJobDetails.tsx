import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import type { ClientJobDetails } from '@erp/types';

type Field = Exclude<keyof ClientJobDetails, 'costingMixId' | 'costCurrency' | 'costBreakdown' | 'stageSettings'>;
const sections = {
  reference: { title: '1. Job / Sales Order reference', fields: [['manualReference', 'Manual reference']] },
  product: { title: '2. Item / product details', fields: [['itemCode', 'Item code'], ['batchLot', 'Batch / lot number']] },
  mixing: { title: '4. Mixing details', fields: [['resinGrade', 'Material / resin grade'], ['additives', 'Additives / colour / masterbatch'], ['mixingRatio', 'Mixing ratio / formula'], ['mixingInstructions', 'Mixing instructions / remarks']] },
  settings: { title: '5. Production settings / process instructions', fields: [['sizeThickness', 'Size / thickness'], ['colour', 'Colour'], ['otherSettings', 'Temperature settings'], ['productionInstructions', 'Production instructions / technical specifications']] },
  handling: { title: '7. Job handling & approval', fields: [['preparedBy', 'Prepared / handled by'], ['preparedDate', 'Prepared date'], ['checkedBy', 'Checked by'], ['checkedDate', 'Checked date']] },
  notes: { title: '8. Additional notes / quality check / dispatch instructions', fields: [['additionalNotes', 'Additional notes'], ['qualityCheck', 'Quality check instructions'], ['dispatchInstructions', 'Dispatch instructions']] },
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
