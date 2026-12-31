import type { ReactNode } from 'react';
import { NumberInput, parseNumericText } from '@erp/components/ui/NumberInput';
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useModels } from '@erp/context/ModelsContext';
import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import type { Department, JobProductionStage } from '@erp/types';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { CLIENT_ROUTING_DEPARTMENTS, departmentKey, removeRoutingDepartment, resolveStepProcess, selectRoutingDepartment, selectStepDepartment, selectStepMachine, selectStepProcess, sequenceSteps, stepMachines } from '@erp/lib/routingSteps';
import { useUnits } from '@erp/lib/unitsApi';
import { workflowRequest } from '@erp/lib/productionWorkflowApi';

export const newRoutingStage = (): JobProductionStage => ({ id: crypto.randomUUID(), name: '', department: '', sequence: 1, required: true, kind: 'production', status: 'Pending', inputQuantity: null, outputQuantity: null, wasteQuantity: null, inputUnit: '', outputUnit: '', wasteUnit: '', operator: '', remarks: '' });

export function RoutingFields({ stages, onChange, readOnly = false, requireOperators = false, renderStepDetails, carryProduction = false }: { stages: JobProductionStage[]; onChange: (stages: JobProductionStage[]) => void; readOnly?: boolean; requireOperators?: boolean; renderStepDetails?: (step: JobProductionStage) => ReactNode; carryProduction?: boolean }) {
  const { machines, processes, reloadRoutingMasters, error: masterError } = useModels();
  const [departments] = useSharedEntry<Department[]>('master-departments', []);
  const { units, loading: unitsLoading, error: unitsError, reload: reloadUnits } = useUnits();
  const [error, setError] = useState('');
  const [otherDepartment, setOtherDepartment] = useState('');
  const [customDepartments, setCustomDepartments] = useState<string[]>([]);
  const [routingMasterError, setRoutingMasterError] = useState(''), [reloading, setReloading] = useState(false);
  const [operators, setOperators] = useState<{ id: string; name: string }[]>([]);

  const refreshRoutingMasters = async () => {
    setReloading(true); setRoutingMasterError('');
    try {
      await reloadRoutingMasters();
      if (!readOnly) {
        const rows = await workflowRequest<{ id: string; name: string }[]>('operators/').catch(() => []);
        setOperators(rows);
      }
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
        <label className="block text-sm text-gray-600">Machine operator name
          <input aria-label={"Machine operator name step " + (index + 1)} required={requireOperators} maxLength={150}
            className={ENTRY_INPUT} list={prefix + "-operators"} value={step.assignedOperatorName ?? ""}
            onChange={event => {
              const name = event.target.value;
              const matches = operators.filter(row => row.name.trim().toLowerCase() === name.trim().toLowerCase());
              edit(step.id, { assignedOperatorName: name, assignedOperatorId: matches.length === 1 ? matches[0].id : undefined });
            }} />
        </label>
        <p className="text-xs text-gray-500">Type a name or choose a suggested user. A unique matching active user is assigned to this step.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {(["expectedOutput", "expectedWasteQuantity"] as const).map(key => <label key={key} className="text-sm text-gray-600">
            {key === "expectedOutput" ? "Production quantity" : "Waste quantity"}
            <NumberInput readOnly={carryProduction && index > 0 && key === "expectedOutput"} min="0" step="any" value={step[key] ?? ""} onChange={event => edit(step.id, { [key]: event.target.value === "" ? undefined : parseNumericText(event.target.value) })} className={ENTRY_INPUT} />
          </label>)}
        </div>
        <p className="text-xs text-gray-500">Planned quantities in the output and waste units above. Operators record actual quantities when completing the step.</p>
        {renderStepDetails?.(step)}
        <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-3 text-sm">
          <label className="mr-auto"><input type="checkbox" checked={step.required} onChange={event => edit(step.id, { required: event.target.checked })} /> Required step</label>
          <button type="button" aria-label={`Move step ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)} className="rounded border px-3 py-1.5 text-navy disabled:opacity-40">Move up</button>
          <button type="button" aria-label={`Move step ${index + 1} down`} disabled={index === stages.length - 1} onClick={() => move(index, 1)} className="rounded border px-3 py-1.5 text-navy disabled:opacity-40">Move down</button>
          <button type="button" aria-label={`Remove step ${index + 1}`} onClick={() => publish(stages.filter(row => row.id !== step.id))} className="rounded border border-red-200 px-3 py-1.5 text-red-700">Remove</button>
        </div>
      </fieldset>;
    })}
    <datalist id={prefix + "-operators"}>{operators.map(row => <option key={row.id} value={row.name} />)}</datalist>
    {!readOnly && <button type="button" disabled={stages.length >= 50} onClick={() => publish([...stages, { ...newRoutingStage(), inputUnit: stages.at(-1)?.outputUnit ?? '', outputUnit: stages.at(-1)?.outputUnit ?? '', wasteUnit: stages.at(-1)?.wasteUnit ?? '' }])} className="rounded-card border border-navy px-4 py-2 text-sm font-medium text-navy disabled:opacity-40">+ Add Step {stages.length + 1}</button>}
    {!stages.length && <p className="text-sm text-gray-500">Start with Step 1. Choose any production process as the first step.</p>}
    {!!stages.length && <ol aria-label="Production sequence" className="flex flex-wrap items-center gap-2 rounded-card bg-gray-50 p-3 text-xs text-gray-600">{stages.map((step, index) => <li key={step.id}><span className="font-medium text-navy">{index + 1}. {step.name || 'Select process'}</span>{step.department && ` · ${step.department}`}{step.machine && ` · ${step.machine}`}{!step.required && ' (optional)'}{index < stages.length - 1 && <span aria-hidden="true" className="ml-2">→</span>}</li>)}</ol>}
  </section>;
}
