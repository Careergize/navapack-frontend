import type { JobProductionStage } from '../types';
import type { Machine } from '../context/ModelsContext';

export const sequenceSteps = (steps: JobProductionStage[]) => steps.map((step, index) => ({ ...step, sequence: index + 1 }));

export const departmentKey = (name: string) => {
  const key = name.trim().toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(department|dept)$/, '');
  return key === 'extruder' ? 'extrusion' : key;
};
export const CLIENT_ROUTING_DEPARTMENTS = ['Extrusion', 'Printing', 'Bag Making', 'D-Punch', 'BOPP Slitting', 'BOPP Pouch'];

/** Add departments in selection order while preserving configured steps. */
export function selectRoutingDepartment(steps: JobProductionStage[], department: string, createStep: () => JobProductionStage) {
  const key = departmentKey(department);
  if (!key || steps.some(step => departmentKey(step.department) === key)) return steps;
  const blank = steps.findIndex(step => !step.department && !step.name && !step.machine &&
    !step.instructions && step.expectedInput == null && step.expectedOutput == null);
  if (steps.length === 1 && blank === 0) return sequenceSteps([{ ...steps[0], department }]);
  if (steps.length >= 50) return steps;
  return sequenceSteps([...steps, { ...createStep(), department }]);
}

export function removeRoutingDepartment(steps: JobProductionStage[], department: string) {
  return sequenceSteps(steps.filter(step => departmentKey(step.department) !== departmentKey(department)));
}

export function selectStepDepartment(step: JobProductionStage, department: string): JobProductionStage {
  if (step.department === department) return step;
  return { ...step, department, processId: undefined, name: '', machineId: undefined, machine: '', qcTemplateIds: [], instructions: '', expectedInput: undefined, expectedOutput: undefined, expectedWasteQuantity: undefined };
}

export function selectStepProcess(step: JobProductionStage, process?: JobProductionStage): JobProductionStage {
  return {
    ...step, name: process?.name ?? '', processId: process?.id,
    department: process?.department ?? step.department,
    inputUnit: process?.inputUnit || step.inputUnit,
    outputUnit: process?.outputUnit || step.outputUnit,
    wasteUnit: process?.wasteUnit || step.wasteUnit,
    instructions: process?.instructions ?? '', qcTemplateIds: [...(process?.qcTemplateIds ?? [])],
    machineId: undefined, machine: '', expectedInput: undefined, expectedOutput: undefined, expectedWasteQuantity: undefined,
  };
}

/** Resolve legacy/custom step names only when the saved process is unambiguous. */
export function resolveStepProcess(step: JobProductionStage, processes: JobProductionStage[]) {
  if (step.processId) return processes.find(process => String(process.id) === String(step.processId));
  const matches = processes.filter(process => departmentKey(process.department) === departmentKey(step.department) &&
    departmentKey(process.name) === departmentKey(step.name) && !!departmentKey(step.name));
  return matches.length === 1 ? matches[0] : undefined;
}

export function stepMachines(step: JobProductionStage, machines: Machine[]) {
  if (!step.processId) return step.department ? machines.filter(machine =>
    machine.active !== false && departmentKey(machine.department ?? '') === departmentKey(step.department)) : [];
  // The explicit process assignment is authoritative. A machine can serve a
  // process in another department, and older records may use a different label.
  return machines.filter(machine => machine.active !== false &&
    ((machine.processIds ?? []).some(id => String(id) === String(step.processId)) ||
      (!machine.processIds?.length && departmentKey(machine.department ?? '') === departmentKey(step.department))));
}

/** When a department has one linked process for the chosen machine, select it too. */
export function selectStepMachine(step: JobProductionStage, machine: Machine | undefined, processes: JobProductionStage[]) {
  if (!machine) return { ...step, machineId: undefined, machine: '' };
  let next = step;
  if (!step.processId && machine.processIds?.length) {
    const matches = processes.filter(p => machine.processIds!.some(id => String(id) === String(p.id)) &&
      departmentKey(p.department) === departmentKey(step.department));
    if (matches.length !== 1) throw new Error('Select the process first to identify the machine assignment.');
    next = selectStepProcess(step, matches[0]);
  }
  return { ...next, machineId: machine.id, machine: machine.name };
}
