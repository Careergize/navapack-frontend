import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import type { ClientJobDetails } from '@erp/types';

type Field = Exclude<keyof ClientJobDetails, 'costingMixId' | 'costCurrency' | 'costBreakdown' | 'stageSettings'>;
const sections = {
  reference: { title: '1. Job / Sales Order reference', fields: [['manualReference', 'Manual reference']] },
  product: { title: '2. Item / product details', fields: [['itemCode', 'Item code'], ['batchLot', 'Batch / lot number']] },
  mixing: { title: '4. Mixing details', fields: [['resinGrade', 'Material / resin grade'], ['additives', 'Additives / colour / masterbatch'], ['mixingRatio', 'Mixing ratio / formula'], ['mixingInstructions', 'Mixing instructions / remarks']] },
  settings: { title: '5. Production settings / process instructions', fields: [['sizeThickness', 'Size / thickness'], ['colour', 'Colour'], ['otherSettings', 'Other settings'], ['productionInstructions', 'Production instructions / technical specifications']] },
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

const costHeads = ['raw', 'processing', 'packing'] as const;
const costKeys = ['material', 'labour', 'power', 'other'] as const;
const amount = (value?: string) => Number(value || 0);
const format = (value: number) => value.toLocaleString('en-UG', { maximumFractionDigits: 2 });
export function ManualJobCosting({ details, onChange, quantity }: { details: ClientJobDetails; onChange: (details: ClientJobDetails) => void; quantity: number }) {
  const total = costHeads.reduce((sum, head) => sum + costKeys.reduce((n, key) => n + amount(details.costBreakdown?.[head]?.[key]), 0), 0);
  return <fieldset className="space-y-3 rounded-card border border-gray-200 p-4">
    <legend className="px-2 font-semibold text-navy">6. Job costing</legend>
    <p className="text-xs text-gray-600">Planned costs come from the selected recipe and are reviewed on the Job Card. Optional document allocations are recorded separately.</p>
    <label className="block text-sm">Document currency<select className={ENTRY_INPUT} value={details.costCurrency ?? ''} onChange={e => onChange({ ...details, costCurrency: e.target.value })}>
      <option value="">Select currency</option><option>UGX</option><option>USD</option></select></label>
    {costHeads.map(head => <div key={head} className="grid gap-2 sm:grid-cols-5">
      <strong className="self-center text-sm">{{ raw: 'Raw material', processing: 'Processing', packing: 'Packing / other' }[head]}</strong>
      {(['material', 'labour', 'power', 'other', 'remarks'] as const).map(key => <label key={key} className="text-xs">{key}
        <input type={key === 'remarks' ? 'text' : 'number'} min="0" step="any" maxLength={2000} className={ENTRY_INPUT}
          value={details.costBreakdown?.[head]?.[key] ?? ''} onChange={e => onChange({ ...details, costBreakdown: {
            ...details.costBreakdown, [head]: { ...details.costBreakdown?.[head], [key]: e.target.value }
          } })} />
      </label>)}
      <p className="text-sm">Total · {format(costKeys.reduce((sum, key) => sum + amount(details.costBreakdown?.[head]?.[key]), 0))}</p>
    </div>)}
    <p className="font-medium">Total · {format(total)}{quantity > 0 ? ` · Rate / unit ${format(total / quantity)}` : ''}</p>
  </fieldset>;
}
