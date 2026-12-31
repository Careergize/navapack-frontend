import { QRCodeSVG } from 'qrcode.react';
import { PrintSignOff } from '@erp/components/PrintSignOff';
import { stageDetailFields } from './ManualJobDetails';
import { useState, type FormEvent } from 'react';
import { Printer, Save } from 'lucide-react';
import { useAuth } from '@erp/context/AuthContext';
import { useJobCards } from '@erp/context/JobCardsContext';
import { useConfirmSharedSave } from '@erp/context/SharedEntriesContext';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { orderedStages, fmtQuantity } from '@erp/lib/jobCards';
import { stageWaste, wastePercent } from '@erp/lib/jobWaste';
import type { ClientJobDetails, JobCard } from '@erp/types';
import { JOB_BUTTON, JOB_PRIMARY, jobDate } from './JobCardUI';


import { JobMixing } from './JobMixing';
import { CLIENT_ROUTING_DEPARTMENTS, departmentKey } from '@erp/lib/routingSteps';
import './ClientJobCard.css';

type TextField = Exclude<keyof ClientJobDetails, 'costBreakdown' | 'costCurrency' | 'stageSettings' | 'costingMixId'>;
const settingFields = [['sizeThickness', 'Size / thickness'], ['colour', 'Colour'], ['otherSettings', 'Temperature settings'], ['instructions', 'Instructions'], ...stageDetailFields] as const;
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
  ['otherSettings', 'Temperature settings', 'Production settings'],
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
export function ClientJobCard({ card, onOpen }: { card: JobCard; onOpen: (tab: 'Production Routing') => void }) {
  const { user } = useAuth();
  const { edit } = useJobCards();

  const confirmSave = useConfirmSharedSave();
  const [draft, setDraft] = useState<ClientJobDetails>(() => ({ ...card.clientDetails }));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const canEdit = ['admin', 'production_manager'].includes(user?.role ?? '') &&
    !card.approval && ['Draft', 'PendingApproval'].includes(card.status);
  const d = card.clientDetails ?? {};
  const sheetUrl = new URL(window.location.href);
  sheetUrl.search = new URLSearchParams({ sheet: '1', item: card.id }).toString();

  const stages = orderedStages(card).filter(s => s.required && s.kind === 'production');
  const routingNames = [...CLIENT_ROUTING_DEPARTMENTS, ...stages.map(s => s.department)]
    .filter((name, index, all) => all.findIndex(n => departmentKey(n) === departmentKey(name)) === index);
  const materials = card.requiredMaterials ?? [];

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
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-2"><button disabled={busy} className={JOB_PRIMARY}><Save size={16}/>{busy ? 'Saving…' : 'Save details'}</button>
        <button type="button" disabled={busy} className={JOB_BUTTON} onClick={() => setEditing(false)}>Cancel</button></div>
    </form>}
    <article className="client-job-sheet">
      <header className="client-job-title flex flex-wrap items-center justify-between gap-4">
        <img src="/erp-assets/Nava-logo.png" alt="Nava Pack" className="h-14 w-auto max-w-[200px] object-contain" />
        <div><h2>Production Job Sheet</h2><span>{card.jobCardNumber} ? {card.status}</span></div>
        <a href={sheetUrl.href} aria-label="Open saved job sheet"><QRCodeSVG value={sheetUrl.href} size={104} marginSize={4} /></a>
      </header>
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
        {card.costingMixing && <JobMixing mix={card.costingMixing.mix} quantity={card.qty} outputKG={card.costingMixing.outputKG} basis={card.costingMixing.basis} />}
        <p className="client-job-hint">Select departments in the required order before mixing. Each completed step passes its output to the next step when units match. Waste is recorded separately at every level.</p>
        <div className="client-job-departments" aria-label="Selected departments">
          {routingNames.map(name => { const step = stages.find(s => departmentKey(s.department) === departmentKey(name));
            return <label key={departmentKey(name)}><input type="checkbox" checked={!!step} disabled />
              <span>{name}{step ? ` · Step ${step.sequence}` : ''}</span></label>;
          })}
        </div>
        <div className="client-job-table-wrap"><table><thead><tr>{['Step / Department', 'Process / Machine', 'Opening balance', 'Closing balance', 'Waste', 'Waste %', 'Operator', 'Date completed', 'Status'].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{stages.map(s => { const waste = s.wasteQuantity; const pct = s.inputUnit === s.wasteUnit ? wastePercent(s.inputQuantity, waste) : null;
            const plannedWaste = s.expectedWasteQuantity ?? stageWaste(s.expectedInput ?? null, s.expectedOutput ?? null, s.inputUnit, s.outputUnit, s.wasteUnit);
            return <tr key={s.id}><td>{s.sequence}. {s.department}</td><td>{s.name}<small>{display(s.machine)}</small></td>
              <td>{fmtQuantity(s.inputQuantity, s.inputUnit)}{s.expectedInput != null && <small>Plan: {fmtQuantity(s.expectedInput, s.inputUnit)}</small>}</td>
              <td>{fmtQuantity(s.outputQuantity, s.outputUnit)}{s.expectedOutput != null && <small>Plan: {fmtQuantity(s.expectedOutput, s.outputUnit)}</small>}</td>
              <td>{fmtQuantity(waste, s.wasteUnit)}{plannedWaste != null && <small>Plan: {fmtQuantity(plannedWaste, s.wasteUnit)}</small>}</td>
              <td>{pct == null ? '—' : pct + '%'}</td><td>{s.operator || s.assignedOperatorName || '—'}</td><td>{jobDate(s.completedAt)}</td><td>{s.status}</td></tr>; })}
            {!stages.length && <tr><td colSpan={9}>No routing steps recorded.</td></tr>}</tbody></table></div>
        <dl className="client-job-fields">{value('Routing sequence / remarks', d.routingRemarks)}</dl>
        <button type="button" className="client-job-actions underline text-navy" onClick={() => onOpen('Production Routing')}>Set department routing</button>
      </section>
      <section><h3 className="client-job-heading">Materials</h3><dl className="client-job-fields">
        {value('Material / Resin', materials.map(m => m.name).join(', '))}{value('Grade', d.resinGrade)}
        {value('Quantity / Unit', materials.map(m => fmtQuantity(m.requiredQuantity, m.unit)).join(' · '))}
        {value('Additives / Colour / Masterbatch', d.additives)}{value('Mixing Ratio / Formula', d.mixingRatio)}
        {value('Mixing Instructions / Remarks', d.mixingInstructions)}
      </dl>
        {materials.length > 0 && <div className="client-job-table-wrap"><table><thead><tr><th>Material</th><th>Required quantity</th><th>Share of mix</th></tr></thead>
          <tbody>{materials.map(m => { const comparable = materials.every(row => row.unit === m.unit);
            const total = comparable ? materials.reduce((sum, row) => sum + row.requiredQuantity, 0) : 0;
            return <tr key={m.id}><td>{m.name}</td><td>{fmtQuantity(m.requiredQuantity, m.unit)}</td>
              <td>{total > 0 ? numeric(m.requiredQuantity / total * 100) + '%' : '—'}</td></tr>;
          })}</tbody></table></div>}
      </section>
      <section>{section(4, 'Production settings and step instructions')}<dl className="client-job-fields">
        {value('Machine / Line', stages.map(s => s.machine).filter(Boolean).join(' · '))}
        {value('Size / Thickness', d.sizeThickness)}{value('Colour', d.colour)}{value('Temperature settings', d.otherSettings)}
        {value('Production instructions / technical specifications', d.productionInstructions ?? card.productionRequirements)}
      </dl>{stages.map(s => <div key={s.id} className="mt-3"><strong>{s.sequence}. {s.department} · {s.name} · {s.machine || 'Machine not assigned'}</strong>
        <dl className="client-job-fields">{settingFields.map(([key, label]) => <div key={key} className="client-job-field"><dt>{label}</dt>
          <dd>{display(d.stageSettings?.[s.id]?.[key] ?? (key === 'instructions' ? s.instructions : undefined))}</dd></div>)}</dl>
        <dl className="client-job-fields">
          {value('Opening balance', s.inputQuantity == null ? `________________ ${s.inputUnit}` : fmtQuantity(s.inputQuantity, s.inputUnit))}
          {value('Closing balance', s.outputQuantity == null ? `________________ ${s.outputUnit}` : fmtQuantity(s.outputQuantity, s.outputUnit))}
          {value('Waste quantity', s.wasteQuantity == null ? `________________ ${s.wasteUnit}` : fmtQuantity(s.wasteQuantity, s.wasteUnit))}
          {value('Operator signature and date', '________________')}
          {value('Job handled by', card.stepRecords?.[s.id]?.handledBy || '________________')}
          {value('Quality result', card.stepRecords?.[s.id]?.qualityResult || '________________')}
          {value('Inspection result', card.stepRecords?.[s.id]?.inspectionResult || '________________')}
          {value('Notes', card.stepRecords?.[s.id]?.notes || '________________')}
          {value('Checked by', card.stepRecords?.[s.id]?.checked?.by || '________________')}
          {value('Approved by', card.stepRecords?.[s.id]?.approved?.by || '________________')}
        </dl>
      </div>)}</section>
      <section>{section(5, 'Job handling and approval')}<dl className="client-job-fields">
        {value('Prepared / Handled By', d.preparedBy)}{value('Prepared Date', d.preparedDate)}
        {value('Checked By', d.checkedBy)}{value('Checked Date', d.checkedDate)}
        {value('Approved By', card.approval?.approvedBy)}{value('Approval Date', card.approval?.approvedAt ? jobDate(card.approval.approvedAt) : undefined)}
      </dl><div className="client-job-signatures">{['Prepared signature', 'Checked signature', 'Approved signature'].map(label => <div key={label}><span></span>{label}</div>)}</div></section>
      <section><h3 className="client-job-heading">Additional notes / quality check / dispatch instructions</h3>
        <dl className="client-job-fields">{value('Additional notes', d.additionalNotes)}{value('Quality check', d.qualityCheck)}
          {value('Dispatch instructions', d.dispatchInstructions)}</dl>
      </section>
      <PrintSignOff allowImages={['admin', 'production_manager', 'receptionist'].includes(user?.role ?? '')} />
    </article>
  </div>;
}
