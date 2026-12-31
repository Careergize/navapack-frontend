import { useState, type FormEvent } from 'react';
import { Printer, Save } from 'lucide-react';
import { useAuth } from '@erp/context/AuthContext';
import { useJobCards } from '@erp/context/JobCardsContext';
import { useConfirmSharedSave } from '@erp/context/SharedEntriesContext';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { orderedStages, fmtQuantity } from '@erp/lib/jobCards';
import { stageWaste, wastePercent } from '@erp/lib/jobWaste';
import type { ClientJobDetails, ClientCostRow, JobCard } from '@erp/types';
import { JOB_BUTTON, JOB_PRIMARY, jobDate } from './JobCardUI';
import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import type { ProductMix } from '@erp/lib/productPricing';
import { CostingModuleDetails } from './CostingModuleDetails';
import { CLIENT_ROUTING_DEPARTMENTS, departmentKey } from '@erp/lib/routingSteps';
import './ClientJobCard.css';

type TextField = Exclude<keyof ClientJobDetails, 'costBreakdown' | 'costCurrency' | 'stageSettings' | 'costingMixId'>;
const settingFields = [['sizeThickness', 'Size / thickness'], ['colour', 'Colour'], ['otherSettings', 'Other setting'], ['instructions', 'Instructions']] as const;
const fields: [TextField, string, string][] = [
  ['manualReference', 'Manual reference', 'Reference'],
  ['itemCode', 'Item code', 'Reference'],
  ['batchLot', 'Batch / lot number', 'Reference'],
  ['routingRemarks', 'Routing sequence / remarks', 'Routing'],
  ['resinGrade', 'Material / resin grade', 'Mixing'],
  ['additives', 'Additives / colour / masterbatch', 'Mixing'],
  ['mixingRatio', 'Mixing ratio / formula', 'Mixing'],
  ['mixingInstructions', 'Mixing instructions / remarks', 'Mixing'],
  ['sizeThickness', 'Size / thickness', 'Production settings'],
  ['colour', 'Colour', 'Production settings'],
  ['otherSettings', 'Other machine settings', 'Production settings'],
  ['productionInstructions', 'Production instructions / technical specifications', 'Production settings'],
  ['preparedBy', 'Prepared by (document name)', 'Document sign-off'],
  ['preparedDate', 'Prepared date', 'Document sign-off'],
  ['checkedBy', 'Checked by (document name)', 'Document sign-off'],
  ['checkedDate', 'Checked date', 'Document sign-off'],
  ['additionalNotes', 'Additional notes', 'Notes'],
  ['qualityCheck', 'Quality check', 'Notes'],
  ['dispatchInstructions', 'Dispatch instructions', 'Notes'],
];
const groups = [...new Set(fields.map(([, , group]) => group))];
const display = (value?: string | null) => value?.trim() || 'Not recorded';
const numeric = (n?: number | null) => n == null ? '—' : n.toLocaleString('en-UG', { maximumFractionDigits: 6 });
const costHeads = [['raw', 'Raw Material'], ['processing', 'Processing / Production'], ['packing', 'Packing / Other']] as const;
const costColumns = [['material', 'Material'], ['labour', 'Labour'], ['power', 'Power'], ['other', 'Other']] as const;
const costTotal = (row?: ClientCostRow): number | null => {
  const values = costColumns.map(([key]) => row?.[key]).filter((v): v is string => v != null && v !== '');
  return values.length ? values.reduce((sum, v) => sum + Number(v), 0) : null;
};

export function ClientJobCard({ card, showCosting, onOpen }: { card: JobCard; showCosting: boolean; onOpen: (tab: 'Production Routing' | 'Costing') => void }) {
  const { user } = useAuth();
  const { edit } = useJobCards();
  const [mixes] = useSharedEntry<ProductMix[]>('costing-mixing', []);
  const confirmSave = useConfirmSharedSave();
  const [draft, setDraft] = useState<ClientJobDetails>(() => ({ ...card.clientDetails }));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const canEdit = ['admin', 'production_manager'].includes(user?.role ?? '') &&
    !card.approval && ['Draft', 'PendingApproval'].includes(card.status);
  const d = card.clientDetails ?? {};
  const mixId = card.costingMixing?.mix.id ?? d.costingMixId;
  const stages = orderedStages(card).filter(s => s.required && s.kind === 'production');
  const routingNames = [...CLIENT_ROUTING_DEPARTMENTS, ...stages.map(s => s.department)]
    .filter((name, index, all) => all.findIndex(n => departmentKey(n) === departmentKey(name)) === index);
  const materials = card.requiredMaterials ?? [];
  const cost = card.plannedCosting;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const cleaned = { ...draft, ...(draft.stageSettings ? { stageSettings: Object.fromEntries(
        Object.entries(draft.stageSettings).filter(([id]) => stages.some(s => s.id === id))) } : {}) };
      await edit(card.id, { modelName: card.modelName, product: card.product, qty: card.qty,
        unit: card.unit, requiredDate: card.requiredDate, specifications: card.specifications,
        productionRequirements: card.productionRequirements, clientDetails: cleaned });
      await confirmSave();
      setEditing(false); setMessage('Job Card details saved.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save details.'); }
    finally { setBusy(false); }
  };
  const section = (n: number, title: string) => <h3 className="client-job-heading">{n}. {title}</h3>;
  const value = (label: string, content?: string | null) => <div className="client-job-field"><dt>{label}</dt><dd>{display(content)}</dd></div>;
  return <div className="space-y-4">
    <div className="client-job-actions flex flex-wrap items-center gap-3">
      <button type="button" className={JOB_PRIMARY} onClick={() => window.print()}><Printer size={16}/> Print Job Card</button>
      {canEdit && <button type="button" className={JOB_BUTTON} onClick={() => { setDraft({ ...d }); setEditing(true); setError(''); }}>Set template details</button>}
      <span className="text-sm text-gray-600">Client format · {card.product ?? card.modelName}</span>
    </div>
    {message && <p role="status" className="client-job-actions text-green-700">{message}</p>}
    {editing && <form onSubmit={save} className="client-job-actions space-y-5 rounded-lg border bg-white p-5">
      <h2 className="font-semibold text-navy">Set client template details</h2>
      <p className="text-sm text-gray-600">Order quantities and approval records remain linked to the Job Card. Document names do not grant approval.</p>
      {showCosting && <label className="block text-sm">Costing product reference
        <select className={ENTRY_INPUT} value={card.costingMixing?.mix.id ?? draft.costingMixId ?? ''} disabled={!!card.costingMixing}
          onChange={e => setDraft({ ...draft, costingMixId: e.target.value })}>
          <option value="">Select saved Costing product</option>
          {mixes.map(m => <option key={m.id} value={m.id}>{m.product}{m.colour ? ' · ' + m.colour : ''}</option>)}
          {card.costingMixing && !mixes.some(m => m.id === card.costingMixing?.mix.id) && <option value={card.costingMixing.mix.id}>{card.costingMixing.mix.product}</option>}
        </select>
        <span className="text-xs text-gray-600">Links the source for display. Existing production requirements remain unchanged.</span>
      </label>}
      {showCosting && !card.costingMixing && draft.costingMixId && <div className="space-y-3">
        <CostingModuleDetails mixId={draft.costingMixId} section="mixing" />
        <CostingModuleDetails mixId={draft.costingMixId} quantity={card.qty} unit={card.unit} section="costing" />
      </div>}
      {groups.map(group => <fieldset key={group} disabled={busy} className="space-y-3">
        <legend className="font-semibold">{group}</legend>
        <div className="grid gap-3 sm:grid-cols-2">{fields.filter(([, , g]) => g === group).map(([key, label]) => <label key={key} className="text-sm">{label}
          {key.endsWith('Date') ? <input type="date" className={ENTRY_INPUT} value={draft[key] ?? ''} onChange={e => setDraft({ ...draft, [key]: e.target.value })} /> :
            <textarea maxLength={2000} rows={2} className={ENTRY_INPUT} value={draft[key] ?? ''} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />}
        </label>)}</div>
      </fieldset>)}
      {stages.length > 0 && <fieldset disabled={busy} className="space-y-3">
        <legend className="font-semibold">Settings by department step</legend>
        {stages.map(s => <div key={s.id} className="rounded-lg border p-3">
          <h3 className="mb-2 font-medium">{s.sequence}. {s.department} · {s.name} · {s.machine || 'Machine not assigned'}</h3>
          <div className="grid gap-2 sm:grid-cols-2">{settingFields.map(([key, label]) => <label key={key} className="text-sm">{label}
            <textarea rows={2} maxLength={2000} className={ENTRY_INPUT} value={draft.stageSettings?.[s.id]?.[key] ?? ''}
              onChange={e => setDraft({ ...draft, stageSettings: { ...draft.stageSettings,
                [s.id]: { ...draft.stageSettings?.[s.id], [key]: e.target.value } } })}/>
          </label>)}</div>
        </div>)}
      </fieldset>}
      {showCosting && <fieldset disabled={busy} className="space-y-3">
        <legend className="font-semibold">Document cost breakdown</legend>
        <p className="text-xs text-gray-600">Enter the client’s allocation by cost head. These document values do not change the planned costing sheet or post costs.</p>
        <label className="text-sm">Currency<select className={ENTRY_INPUT} value={draft.costCurrency ?? ''} onChange={e => setDraft({ ...draft, costCurrency: e.target.value })}>
          <option value="">Select currency</option><option>UGX</option><option>USD</option>
        </select></label>
        {costHeads.map(([head, label]) => <div key={head} className="space-y-2 rounded-lg border p-3">
          <h3 className="font-medium">{label}</h3><div className="grid gap-2 sm:grid-cols-4">
            {costColumns.map(([key, title]) => <label key={key} className="text-sm">{title}<input type="number" min="0" step="any" className={ENTRY_INPUT}
              value={draft.costBreakdown?.[head]?.[key] ?? ''} onChange={e => setDraft({ ...draft, costBreakdown: { ...draft.costBreakdown,
                [head]: { ...draft.costBreakdown?.[head], [key]: e.target.value } } })}/></label>)}
          </div><label className="text-sm">Remarks<input className={ENTRY_INPUT} maxLength={2000} value={draft.costBreakdown?.[head]?.remarks ?? ''}
            onChange={e => setDraft({ ...draft, costBreakdown: { ...draft.costBreakdown, [head]: { ...draft.costBreakdown?.[head], remarks: e.target.value } } })}/></label>
        </div>)}
      </fieldset>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-2"><button disabled={busy} className={JOB_PRIMARY}><Save size={16}/>{busy ? 'Saving…' : 'Save details'}</button>
        <button type="button" disabled={busy} className={JOB_BUTTON} onClick={() => setEditing(false)}>Cancel</button></div>
    </form>}
    <article className="client-job-sheet">
      <header className="client-job-title"><p>Manufacturing</p><h2>Job Card</h2><span>{card.jobCardNumber} · {card.status}</span></header>
      <section>{section(1, 'Job / Sales Order reference')}<dl className="client-job-fields">
        {value('Job Card No.', card.jobCardNumber)}{value('Date', card.createdDate ? jobDate(card.createdDate) : undefined)}
        {value('Reference type', card.salesOrderId ? 'Sales Order' : 'Manual')}{value('Sales Order / Manual Ref. No.', card.salesOrderNumber ?? d.manualReference)}
      </dl></section>
      <section>{section(2, 'Item / product details')}<dl className="client-job-fields">
        {value('Item / Product Name', card.product ?? card.modelName)}{value('Item Code', d.itemCode)}
        {value('Customer', card.customerName)}{value('Product Description / Specification', card.specifications)}
        {value('Order Quantity / Unit', fmtQuantity(card.qty, card.unit))}{value('Required Delivery Date', card.requiredDate ? jobDate(card.requiredDate) : undefined)}
        {value('Batch / Lot No.', d.batchLot)}
      </dl></section>
      <section>{section(3, 'Department routing')}
        <p className="client-job-hint">Select departments in the required order before mixing. Each completed step passes its output to the next step when units match. Waste is recorded separately at every level.</p>
        <div className="client-job-departments" aria-label="Selected departments">
          {routingNames.map(name => { const step = stages.find(s => departmentKey(s.department) === departmentKey(name));
            return <label key={departmentKey(name)}><input type="checkbox" checked={!!step} disabled />
              <span>{name}{step ? ` · Step ${step.sequence}` : ''}</span></label>;
          })}
        </div>
        <div className="client-job-table-wrap"><table><thead><tr>{['Step / Department', 'Process / Machine', 'Opening balance', 'Closing balance', 'Waste', 'Waste %', 'Operator', 'Date completed', 'Status'].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{stages.map(s => { const waste = s.wasteQuantity; const pct = s.inputUnit === s.wasteUnit ? wastePercent(s.inputQuantity, waste) : null;
            const plannedWaste = stageWaste(s.expectedInput ?? null, s.expectedOutput ?? null, s.inputUnit, s.outputUnit, s.wasteUnit);
            return <tr key={s.id}><td>{s.sequence}. {s.department}</td><td>{s.name}<small>{display(s.machine)}</small></td>
              <td>{fmtQuantity(s.inputQuantity, s.inputUnit)}{s.expectedInput != null && <small>Plan: {fmtQuantity(s.expectedInput, s.inputUnit)}</small>}</td>
              <td>{fmtQuantity(s.outputQuantity, s.outputUnit)}{s.expectedOutput != null && <small>Plan: {fmtQuantity(s.expectedOutput, s.outputUnit)}</small>}</td>
              <td>{fmtQuantity(waste, s.wasteUnit)}{plannedWaste != null && <small>Plan: {fmtQuantity(plannedWaste, s.wasteUnit)}</small>}</td>
              <td>{pct == null ? '—' : pct + '%'}</td><td>{s.operator || '—'}</td><td>{jobDate(s.completedAt)}</td><td>{s.status}</td></tr>; })}
            {!stages.length && <tr><td colSpan={9}>No routing steps recorded.</td></tr>}</tbody></table></div>
        <dl className="client-job-fields">{value('Routing sequence / remarks', d.routingRemarks)}</dl>
        <button type="button" className="client-job-actions underline text-navy" onClick={() => onOpen('Production Routing')}>Set department routing</button>
      </section>
      <section>{section(4, 'Mixing details')}<dl className="client-job-fields">
        {value('Material / Resin', materials.map(m => m.name).join(', '))}{value('Grade', d.resinGrade)}
        {value('Quantity / Unit', materials.map(m => fmtQuantity(m.requiredQuantity, m.unit)).join(' · '))}
        {value('Additives / Colour / Masterbatch', d.additives)}{value('Mixing Ratio / Formula', d.mixingRatio)}
        {value('Mixing Instructions / Remarks', d.mixingInstructions)}
      </dl>
        {mixId && <CostingModuleDetails mixId={mixId} snapshot={card.costingMixing} section="mixing" />}
        {materials.length > 0 && <div className="client-job-table-wrap"><table><thead><tr><th>Material</th><th>Required quantity</th><th>Share of mix</th></tr></thead>
          <tbody>{materials.map(m => { const comparable = materials.every(row => row.unit === m.unit);
            const total = comparable ? materials.reduce((sum, row) => sum + row.requiredQuantity, 0) : 0;
            return <tr key={m.id}><td>{m.name}</td><td>{fmtQuantity(m.requiredQuantity, m.unit)}</td>
              <td>{total > 0 ? numeric(m.requiredQuantity / total * 100) + '%' : '—'}</td></tr>;
          })}</tbody></table></div>}
      </section>
      <section>{section(5, 'Production setting / process instructions')}<dl className="client-job-fields">
        {value('Machine / Line', stages.map(s => s.machine).filter(Boolean).join(' · '))}
        {value('Size / Thickness', d.sizeThickness)}{value('Colour', d.colour)}{value('Other Setting', d.otherSettings)}
        {value('Production instructions / technical specifications', d.productionInstructions ?? card.productionRequirements)}
      </dl>{stages.map(s => <div key={s.id} className="mt-3"><strong>{s.sequence}. {s.department} · {s.name} · {s.machine || 'Machine not assigned'}</strong>
        <dl className="client-job-fields">{settingFields.map(([key, label]) => <div key={key} className="client-job-field"><dt>{label}</dt>
          <dd>{display(d.stageSettings?.[s.id]?.[key] ?? (key === 'instructions' ? s.instructions : undefined))}</dd></div>)}</dl>
      </div>)}</section>
      {showCosting && <section>{section(6, 'Job costing')}<p className="client-job-hint">Document breakdown {d.costCurrency ? '· ' + d.costCurrency : '· Not allocated'}. Planned costing {cost ? '· ' + cost.input.currency : '· Not recorded'}.</p>
        {mixId && <CostingModuleDetails mixId={mixId} snapshot={card.costingMixing} quantity={card.qty} unit={card.unit} section="costing" />}
        <div className="client-job-table-wrap"><table><thead><tr>{['Cost head', 'Material', 'Labour', 'Power', 'Other', 'Total', 'Rate / unit', 'Remarks'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>
          {d.costBreakdown ? <>
            {costHeads.map(([head, label]) => { const row = d.costBreakdown?.[head], total = costTotal(row);
              return <tr key={head}><td>{label}</td>{costColumns.map(([key]) => <td key={key}>{row?.[key] ? numeric(Number(row[key])) : '—'}</td>)}
                <td>{numeric(total)}</td><td>{numeric(total != null && card.qty > 0 ? total / card.qty : null)}</td><td>{display(row?.remarks)}</td></tr>;
            })}
            <tr><th>TOTAL</th>{costColumns.map(([key]) => { const values = costHeads.map(([head]) => d.costBreakdown?.[head]?.[key]).filter((v): v is string => !!v);
              return <td key={key}>{numeric(values.length ? values.reduce((sum, v) => sum + Number(v), 0) : null)}</td>; })}
              <th>{numeric(costHeads.some(([head]) => costTotal(d.costBreakdown?.[head]) != null) ? costHeads.reduce((sum, [head]) => sum + (costTotal(d.costBreakdown?.[head]) ?? 0), 0) : null)}</th>
              <td>{numeric(card.qty > 0 && costHeads.some(([head]) => costTotal(d.costBreakdown?.[head]) != null) ? costHeads.reduce((sum, [head]) => sum + (costTotal(d.costBreakdown?.[head]) ?? 0), 0) / card.qty : null)}</td><td>Per {card.unit || 'output unit'}</td></tr>
          </> : <>
          <tr><td>Raw Material</td><td>{numeric(cost?.totals?.materialCost)}</td><td>—</td><td>—</td><td>—</td><td>{numeric(cost?.totals?.materialCost)}</td><td>—</td><td>Planned</td></tr>
          <tr><td>Processing / Production</td><td>—</td><td>—</td><td>—</td><td>—</td><td>{numeric(cost?.totals?.processCost)}</td><td>—</td><td>Process total</td></tr>
          <tr><td>Packing / Other</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td><td>Not separately classified</td></tr>
          <tr><th>TOTAL</th><td>{numeric(cost?.totals?.materialCost)}</td><td>—</td><td>—</td><td>{numeric(cost?.totals ? (cost.input.overheads ?? 0) + (cost.input.additionalCosts ?? 0) : null)}</td>
            <th>{numeric(cost?.totals?.productionCost)}</th><td>{numeric(cost?.totals?.costPerUnit)}</td><td>Per {card.unit || 'output unit'}</td></tr>
          </>}
        </tbody></table></div>
        {d.costBreakdown && <p className="client-job-hint">Document allocations are separate from the planned costing sheet. Blank cells are unallocated.
          {cost?.totals && d.costCurrency === cost.input.currency && <> Planned production total: {numeric(cost.totals.productionCost)} {cost.input.currency}.</>}</p>}
        <button type="button" className="client-job-actions underline text-navy" onClick={() => onOpen('Costing')}>Open costing</button>
      </section>}
      <section>{section(7, 'Job handling & approval')}<dl className="client-job-fields">
        {value('Prepared / Handled By', d.preparedBy)}{value('Prepared Date', d.preparedDate)}
        {value('Checked By', d.checkedBy)}{value('Checked Date', d.checkedDate)}
        {value('Approved By', card.approval?.approvedBy)}{value('Approval Date', card.approval?.approvedAt ? jobDate(card.approval.approvedAt) : undefined)}
      </dl><div className="client-job-signatures">{['Prepared signature', 'Checked signature', 'Approved signature'].map(label => <div key={label}><span></span>{label}</div>)}</div></section>
      <section><h3 className="client-job-heading">Additional notes / quality check / dispatch instructions</h3>
        <dl className="client-job-fields">{value('Additional notes', d.additionalNotes)}{value('Quality check', d.qualityCheck)}
          {value('Dispatch instructions', d.dispatchInstructions)}</dl>
      </section>
    </article>
  </div>;
}
