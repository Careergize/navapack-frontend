import { useState, type FormEvent } from 'react';
import { FormInput } from '../../components/DateInput';
import { formatDisplayDate } from '../lib/formatDisplayDate';
import { useConfirmSharedSave } from '@erp/context/SharedEntriesContext';
import { useJobCards } from '@erp/context/JobCardsContext';
import { useAuth } from '@erp/context/AuthContext';
import { productionStages } from '@erp/lib/jobCards';
import { stageWaste, wastePercent } from '@erp/lib/jobWaste';
import type { JobCard } from '@erp/types';
import { ENTRY_INPUT } from './ui/SearchSelect';

export function ProductionRuns({ card }: { card: JobCard }) {
  const confirmSave = useConfirmSharedSave();
  const { recordRun } = useJobCards();
  const { user } = useAuth();
  const [error, setError] = useState('');
  const stages = productionStages(card).filter(s => s.status !== 'Completed');
  const can = ['admin', 'production_manager', 'production_operator'].includes(user?.role ?? '') &&
    ['MaterialIssued', 'Issued', 'InProduction', 'OnHold'].includes(card.status);
  return <details className="rounded-card border p-4">
    <summary>Production runs · {card.productionRuns?.length ?? 0} recorded</summary>
    <p className="text-xs">Runs accumulate within each department step. Completing a step hands its output to the next step.</p>
    {card.productionRuns?.map(r => <p key={r.id} className="text-sm">{r.number} · {card.productionStages?.find(s => s.id === r.stageId)?.name} · Input {r.inputQuantity} {r.inputUnit} · Output {r.outputQuantity} {r.outputUnit} · Waste {r.wasteQuantity} {r.wasteUnit} · {r.operator} · {formatDisplayDate(r.startedAt)} → {formatDisplayDate(r.completedAt)}</p>)}
    {can && stages.length > 0 && <RunForm key={card.id} stages={stages} card={card} operator={user?.name ?? ''} onError={setError}
      onSave={async run => { recordRun(card.id, run.data, run.finish); await confirmSave(); setError(''); }} />}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </details>;
}

type Stage = ReturnType<typeof productionStages>[number];
type Run = NonNullable<JobCard['productionRuns']>[number];
function RunForm({ stages, card, operator, onSave, onError }: {
  stages: Stage[]; card: JobCard; operator: string;
  onSave: (run: { data: Run; finish: boolean }) => Promise<void>; onError: (error: string) => void;
}) {
  const [stageId, setStageId] = useState(stages[0].id);
  const [input, setInput] = useState(''), [output, setOutput] = useState(''), [manualWaste, setManualWaste] = useState('');
  const [automatic, setAutomatic] = useState(true), [busy, setBusy] = useState(false);
  const stage = stages.find(s => s.id === stageId) ?? stages[0];
  const calculated = stageWaste(input === '' ? null : Number(input), output === '' ? null : Number(output),
    stage.inputUnit, stage.outputUnit, stage.wasteUnit);
  const percent = wastePercent(input === '' ? null : Number(input), automatic ? calculated : manualWaste === '' ? null : Number(manualWaste));
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    const waste = automatic ? calculated : manualWaste === '' ? null : Number(manualWaste);
    if (waste == null || !Number.isFinite(waste) || waste < 0) { onError('Enter valid waste or use matching units for automatic calculation.'); return; }
    setBusy(true);
    try {
      await onSave({ data: { id: `run-${card.id}-${card.productionRuns?.length ?? 0}`, number: String(f.get('number')),
        stageId: stage.id, inputQuantity: Number(input), outputQuantity: Number(output), wasteQuantity: waste,
        inputUnit: stage.inputUnit, outputUnit: stage.outputUnit, wasteUnit: stage.wasteUnit,
        startedAt: new Date(String(f.get('start'))).toISOString(), completedAt: new Date(String(f.get('end'))).toISOString(),
        operator, remarks: String(f.get('remarks')) }, finish: f.get('finish') === 'on' });
      form.reset(); setInput(''); setOutput(''); setManualWaste(''); setAutomatic(true);
    } catch (err) { onError(err instanceof Error ? err.message : 'Unable to record run.'); }
    finally { setBusy(false); }
  };
  return <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={submit}>
    <label>Department / step<select value={stage.id} onChange={e => setStageId(e.target.value)} className={ENTRY_INPUT}>
      {stages.map(s => <option key={s.id} value={s.id}>{s.sequence}. {s.department} · {s.name}</option>)}
    </select></label>
    <label>Run reference<FormInput name="number" required className={ENTRY_INPUT}/></label>
    <label>Input ({stage.inputUnit})<input type="number" required min="0.000001" step="any" value={input} onChange={e => setInput(e.target.value)} className={ENTRY_INPUT}/></label>
    <label>Output ({stage.outputUnit})<input type="number" required min="0" step="any" value={output} onChange={e => setOutput(e.target.value)} className={ENTRY_INPUT}/></label>
    <label>Waste ({stage.wasteUnit})<input type="number" required min="0" step="any" readOnly={automatic}
      value={automatic ? calculated ?? '' : manualWaste} onChange={e => setManualWaste(e.target.value)} className={ENTRY_INPUT}/></label>
    <label><input type="checkbox" checked={automatic} onChange={e => setAutomatic(e.target.checked)}/> Calculate waste from input − output</label>
    <p className="text-xs text-gray-600">Waste share {percent == null ? '—' : `${percent}%`}. Automatic calculation requires matching units and assumes the difference is waste.</p>
    <label>Started<FormInput name="start" type="datetime-local" required className={ENTRY_INPUT}/></label>
    <label>Finished execution<FormInput name="end" type="datetime-local" required className={ENTRY_INPUT}/></label>
    <label>Remarks<FormInput name="remarks" className={ENTRY_INPUT}/></label>
    <label><input type="checkbox" name="finish"/> Final run: complete this stage</label>
    <button disabled={busy} className="rounded-card border p-2">{busy ? 'Recording…' : 'Record run'}</button>
  </form>;
}
