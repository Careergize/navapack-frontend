import { NumberInput, parseNumericText } from '@erp/components/ui/NumberInput';
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuality } from '@erp/context/QualityContext';
import { useModels } from '@erp/context/ModelsContext';
import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import type { Department, JobProductionStage } from '@erp/types';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { CLIENT_ROUTING_DEPARTMENTS, departmentKey, removeRoutingDepartment, resolveStepProcess, selectRoutingDepartment, selectStepDepartment, selectStepMachine, selectStepProcess, sequenceSteps, stepMachines } from '@erp/lib/routingSteps';
import { useUnits } from '@erp/lib/unitsApi';
import { workflowRequest } from '@erp/lib/productionWorkflowApi';

export const newRoutingStage = (): JobProductionStage => ({ id: crypto.randomUUID(), name: '', department: '', sequence: 1, required: true, kind: 'production', status: 'Pending', inputQuantity: null, outputQuantity: null, wasteQuantity: null, inputUnit: '', outputUnit: '', wasteUnit: '', operator: '', remarks: '' });

export function RoutingFields({ stages, onChange, readOnly = false, requireOperators = false }: { stages: JobProductionStage[]; onChange: (stages: JobProductionStage[]) => void; readOnly?: boolean; requireOperators?: boolean }) {
  const { templates } = useQuality();
  const { machines, processes, saveProcess, reloadRoutingMasters, error: masterError } = useModels();
  const [departments] = useSharedEntry<Department[]>('master-departments', []);
  const { units, loading: unitsLoading, error: unitsError, reload: reloadUnits } = useUnits();
  const [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const [otherDepartment, setOtherDepartment] = useState('');
  const [customDepartments, setCustomDepartments] = useState<string[]>([]);
  const [routingMasterError, setRoutingMasterError] = useState(''), [reloading, setReloading] = useState(false);
  const [operators, setOperators] = useState<{ id: string; name: string }[]>([]);
  const [operatorError, setOperatorError] = useState('');
  useEffect(() => {
    if (readOnly) return;
    let active = true;
    void workflowRequest<{ id: string; name: string }[]>('operators/').then(rows => { if (active) setOperators(rows); })
      .catch(() => { if (active) setOperatorError('Unable to load production operators and supervisors. Refresh processes and machines to retry.'); });
    return () => { active = false; };
  }, [readOnly]);
  const refreshRoutingMasters = async () => {
    setReloading(true); setRoutingMasterError('');
    try {
      await reloadRoutingMasters();
      const rows = await workflowRequest<{ id: string; name: string }[]>('operators/');
      setOperators(rows); setOperatorError('');
    }
    catch (cause) { setRoutingMasterError(cause instanceof Error ? cause.message : 'Unable to load assigned machines.'); }
    finally { setReloading(false); }
  };
  useEffect(() => { void refreshRoutingMasters(); }, [reloadRoutingMasters]);
  const prefix = useId();
  const publish = (next: JobProductionStage[]) => onChange(sequenceSteps(next));
  const edit = (id: string, change: Partial<JobProductionStage>) => publish(stages.map(step => step.id === id ? { ...step, ...change } : step));
  const move = (index: number, direction: number) => {
    const next = [...stages];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    publish(next);
  };
  const departmentNames = [...new Set([...departments.map(d => d.name), ...processes.map(p => p.department), ...machines.map(m => m.department), ...stages.map(s => s.department)].filter(Boolean))].sort();
  const routingDepartments = [...CLIENT_ROUTING_DEPARTMENTS, ...departmentNames, ...customDepartments]
    .filter((name, index, all) => all.findIndex(n => departmentKey(n) === departmentKey(name)) === index)
    .map(name => departmentNames.find(n => departmentKey(n) === departmentKey(name)) ?? name);
  const selected = (name: string) => stages.some(s => departmentKey(s.department) === departmentKey(name));
  const toggleDepartment = (name: string, checked: boolean) => {
    if (readOnly) return;
    if (checked) { publish(selectRoutingDepartment(stages, name, newRoutingStage)); return; }
    const matching = stages.filter(s => departmentKey(s.department) === departmentKey(name));
    const configured = matching.some(s => s.name || s.machine || s.instructions || s.expectedInput != null || s.expectedOutput != null);
    if (configured && !window.confirm(`Remove all ${name} steps and their configured settings from this draft route?`)) return;
    publish(removeRoutingDepartment(stages, name));
  };
  const addOther = () => {
    const name = otherDepartment.trim();
    if (!name || !departmentKey(name)) return;
    const existing = routingDepartments.find(n => departmentKey(n) === departmentKey(name));
    const chosen = existing ?? name;
    if (!existing) setCustomDepartments(current => [...current, name]);
    if (!selected(chosen)) toggleDepartment(chosen, true);
    setOtherDepartment('');
  };
  return <section className="space-y-4" aria-label="Production steps">
    <div className="rounded-card bg-sky-50 p-4"><h3 className="font-semibold text-navy">Build the production workflow</h3><p className="mt-1 text-sm text-gray-600">Choose the department, process and machine for Step 1. Add steps until production is complete, in the order they should run.</p></div>
    <fieldset disabled={readOnly} className="space-y-3 rounded-card border border-gray-200 bg-white p-4">
      <legend className="px-2 text-sm font-semibold text-navy">Department routing</legend>
      <p className="text-sm text-gray-600">Tick departments in the order required before mixing. Each tick adds the next step. Use Move up or Move down to change the sequence.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{routingDepartments.map(name => {
        const checked = selected(name);
        return <label key={departmentKey(name)} className={`flex items-center gap-3 rounded-lg border p-3 text-sm ${checked ? 'border-navy bg-sky-50 text-navy' : 'border-gray-200'}`}>
          <input type="checkbox" checked={checked} disabled={!checked && stages.length >= 50} onChange={e => toggleDepartment(name, e.target.checked)} />
          <span>{name}</span>{checked && <span className="ml-auto text-xs text-gray-500">Step {stages.findIndex(s => departmentKey(s.department) === departmentKey(name)) + 1}</span>}
        </label>;
      })}</div>
      {!readOnly && <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-sm">Other department<input className={ENTRY_INPUT} value={otherDepartment} maxLength={150}
          onChange={e => setOtherDepartment(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addOther(); } }} /></label>
        <button type="button" disabled={!otherDepartment.trim() || stages.length >= 50} onClick={addOther}>Add department</button>
      </div>}
      <p className="text-xs text-gray-500">Set the process, assigned machine and units for each selected step below.</p>
    </fieldset>
    {masterError && !readOnly && <p role="alert" className="whitespace-pre-line text-sm text-amber-800">{masterError}</p>}
    {!readOnly && <div className="flex flex-wrap items-center gap-3 text-sm">
      <button type="button" disabled={reloading} onClick={() => void refreshRoutingMasters()} className="text-navy underline disabled:opacity-40">{reloading ? 'Loading machines…' : 'Refresh processes and machines'}</button>
      <Link to="/machines" className="text-navy underline">Manage machine assignments</Link>
    </div>}
    {routingMasterError && !readOnly && <p role="alert" className="text-sm text-amber-800">{routingMasterError}</p>}
    {operatorError && !readOnly && <p role="alert" className="text-sm text-amber-800">{operatorError}</p>}
    {requireOperators && !readOnly && !operatorError && !operators.length && <p className="text-sm text-amber-800">Add an active Production Operator or Production Manager in Users to assign each step.</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {!readOnly && <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500"><button type="button" disabled={unitsLoading} onClick={reloadUnits} className="text-navy underline disabled:opacity-40">Refresh units</button>{unitsLoading && <span role="status">Loading saved units…</span>}{!unitsLoading && !unitsError && !units.length && <span>Add units in Masters → Units to select them here.</span>}</div>}
    {unitsError && !readOnly && <p role="alert" className="text-sm text-amber-800">{unitsError}</p>}
    {stages.map((step, index) => {
      const availableProcesses = processes.filter(process => !step.department || departmentKey(process.department) === departmentKey(step.department));
      const linkedProcess = resolveStepProcess(step, processes);
      const availableMachines = stepMachines({ ...step, processId: linkedProcess?.id ?? step.processId }, machines);
      return <fieldset key={step.id} disabled={readOnly} className="space-y-4 rounded-card border border-gray-200 bg-white p-4">
        <legend className="px-2 text-sm font-semibold text-navy">Step {index + 1}{step.name ? ` · ${step.name}` : ''}</legend>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="text-sm text-gray-600">Department<select aria-label={`Department step ${index + 1}`} className={ENTRY_INPUT} value={step.department} onChange={event => edit(step.id, selectStepDepartment(step, event.target.value))}><option value="">Select department</option>{departmentNames.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
          <label className="text-sm text-gray-600">Process<select aria-label={`Process step ${index + 1}`} className={ENTRY_INPUT} value={linkedProcess ? linkedProcess.id : step.name ? 'custom' : ''} onChange={event => edit(step.id, selectStepProcess(step, processes.find(process => process.id === event.target.value)))}><option value="">Select process</option>{step.name && !linkedProcess && <option value="custom">{step.name} (custom)</option>}{availableProcesses.map(process => <option key={process.id} value={process.id}>{process.name}</option>)}</select></label>
          <label className="text-sm text-gray-600">Machine<select aria-label={`Machine step ${index + 1}`} className={ENTRY_INPUT} value={step.machineId ?? ''} onChange={event => {
            try { const next = selectStepMachine({ ...step, processId: linkedProcess?.id ?? step.processId }, availableMachines.find(m => m.id === event.target.value), processes); edit(step.id, next); setError(''); }
            catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to select machine.'); }
          }}><option value="">{!availableMachines.length ? 'No active machines assigned' : 'Select machine'}</option>{step.machineId && !availableMachines.some(m => m.id === step.machineId) && <option value={step.machineId} disabled>{step.machine || 'Saved machine'} (saved)</option>}{availableMachines.map(machine => <option key={machine.id} value={machine.id}>{machine.name} · {machine.department}</option>)}</select><span className="mt-1 block text-xs text-gray-500">{linkedProcess ? 'Active machines assigned to this process.' : 'Department machines are shown until a process is selected.'}</span></label>
            {(['inputUnit', 'outputUnit', 'wasteUnit'] as const).map(key => <label key={key} className="text-sm text-gray-600">{{ inputUnit: 'Input unit', outputUnit: 'Output unit', wasteUnit: 'Waste unit' }[key]}<select aria-label={`${{ inputUnit: 'Input unit', outputUnit: 'Output unit', wasteUnit: 'Waste unit' }[key]} step ${index + 1}`} className={ENTRY_INPUT} value={step[key]} onChange={event => edit(step.id, { [key]: event.target.value })}><option value="">Select unit</option>{step[key] && !units.some(unit => unit.code === step[key]) && <option value={step[key]}>{step[key]} (saved)</option>}{units.map(unit => <option key={unit.id} value={unit.code}>{unit.code} · {unit.name}</option>)}</select></label>)}
        </div>
        <label className="block text-sm text-gray-600">Assigned operator / supervisor
          <select aria-label={`Assigned operator step ${index + 1}`} required={requireOperators} className={ENTRY_INPUT}
            value={step.assignedOperatorId ?? ''} onChange={event => {
              const selected = operators.find(row => row.id === event.target.value);
              edit(step.id, { assignedOperatorId: selected?.id, assignedOperatorName: selected?.name });
            }}>
            <option value="">Select operator or supervisor</option>
            {step.assignedOperatorId && !operators.some(row => row.id === step.assignedOperatorId) && <option value={step.assignedOperatorId}>{step.assignedOperatorName || 'Saved assignment'}</option>}
            {operators.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </label>
        <details className="rounded-lg bg-gray-50 p-3" open={!step.name || !step.department || !step.inputUnit || !step.outputUnit || !step.wasteUnit}>
          <summary className="cursor-pointer text-sm font-medium text-navy">Additional step details and instructions</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="text-sm text-gray-600">Process name<input aria-label={`Process name step ${index + 1}`} className={ENTRY_INPUT} value={step.name} onChange={event => edit(step.id, { name: event.target.value, processId: undefined, machineId: undefined, machine: '' })} /></label>
            <label className="text-sm text-gray-600">Department name<input list={`${prefix}-departments`} className={ENTRY_INPUT} value={step.department} onChange={event => edit(step.id, selectStepDepartment(step, event.target.value))} /></label>
            <label className="text-sm text-gray-600">Machine name (optional)<input className={ENTRY_INPUT} value={step.machine ?? ''} onChange={event => edit(step.id, { machine: event.target.value, machineId: undefined })} /></label>
            {(['expectedInput', 'expectedOutput'] as const).map(key => <label key={key} className="text-sm text-gray-600">{key === 'expectedInput' ? 'Planned input quantity' : 'Planned output quantity'}<NumberInput min="0" step="any" value={step[key] ?? ''} onChange={event => edit(step.id, { [key]: event.target.value === '' ? undefined : parseNumericText(event.target.value) })} className={ENTRY_INPUT} /></label>)}
            <label className="text-sm text-gray-600">Instructions<textarea className={ENTRY_INPUT} value={step.instructions ?? ''} onChange={event => edit(step.id, { instructions: event.target.value })} /></label>
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-sm">{templates.filter(t => t.category === 'production' && t.active && !templates.some(n => n.id === t.id && n.revision > t.revision)).map(template => <label key={template.id}><input type="checkbox" checked={step.qcTemplateIds?.includes(template.id) ?? false} onChange={event => edit(step.id, { qcTemplateIds: event.target.checked ? [...(step.qcTemplateIds ?? []), template.id] : (step.qcTemplateIds ?? []).filter(id => id !== template.id) })} /> QC: {template.name}</label>)}</div>
          {!readOnly && <button type="button" disabled={saving} className="mt-3 text-sm text-navy underline" onClick={async () => {
            setSaving(true); setError('');
            try { const saved = await saveProcess(step); edit(step.id, { processId: saved.id, machineId: undefined }); }
            catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save process.'); }
            finally { setSaving(false); }
          }}>Save process for reuse</button>}
        </details>
        <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-3 text-sm">
          <label className="mr-auto"><input type="checkbox" checked={step.required} onChange={event => edit(step.id, { required: event.target.checked })} /> Required step</label>
          <button type="button" aria-label={`Move step ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)} className="rounded border px-3 py-1.5 text-navy disabled:opacity-40">Move up</button>
          <button type="button" aria-label={`Move step ${index + 1} down`} disabled={index === stages.length - 1} onClick={() => move(index, 1)} className="rounded border px-3 py-1.5 text-navy disabled:opacity-40">Move down</button>
          <button type="button" aria-label={`Remove step ${index + 1}`} onClick={() => publish(stages.filter(row => row.id !== step.id))} className="rounded border border-red-200 px-3 py-1.5 text-red-700">Remove</button>
        </div>
      </fieldset>;
    })}
    <datalist id={`${prefix}-departments`}>{departmentNames.map(name => <option key={name} value={name} />)}</datalist>
    {!readOnly && <button type="button" disabled={stages.length >= 50} onClick={() => publish([...stages, { ...newRoutingStage(), inputUnit: stages.at(-1)?.outputUnit ?? '', outputUnit: stages.at(-1)?.outputUnit ?? '', wasteUnit: stages.at(-1)?.wasteUnit ?? '' }])} className="rounded-card border border-navy px-4 py-2 text-sm font-medium text-navy disabled:opacity-40">+ Add Step {stages.length + 1}</button>}
    {!stages.length && <p className="text-sm text-gray-500">Start with Step 1. Choose any production process as the first step.</p>}
    {!!stages.length && <ol aria-label="Production sequence" className="flex flex-wrap items-center gap-2 rounded-card bg-gray-50 p-3 text-xs text-gray-600">{stages.map((step, index) => <li key={step.id}><span className="font-medium text-navy">{index + 1}. {step.name || 'Select process'}</span>{step.department && ` · ${step.department}`}{step.machine && ` · ${step.machine}`}{!step.required && ' (optional)'}{index < stages.length - 1 && <span aria-hidden="true" className="ml-2">→</span>}</li>)}</ol>}
  </section>;
}
