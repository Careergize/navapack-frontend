import type { JobProductionStage } from '../types';
import type { Machine } from '../context/ModelsContext';

export const sequenceSteps = (steps: JobProductionStage[]) => steps.map((step, index) => ({ ...step, sequence: index + 1 }));

export const departmentKey = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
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
  return { ...step, department, processId: undefined, name: '', machineId: undefined, machine: '', qcTemplateIds: [], instructions: '', expectedInput: undefined, expectedOutput: undefined };
}

export function selectStepProcess(step: JobProductionStage, process?: JobProductionStage): JobProductionStage {
  return {
    ...step, name: process?.name ?? '', processId: process?.id,
    department: process?.department ?? step.department,
    inputUnit: process?.inputUnit || step.inputUnit,
    outputUnit: process?.outputUnit || step.outputUnit,
    wasteUnit: process?.wasteUnit || step.wasteUnit,
    instructions: process?.instructions ?? '', qcTemplateIds: [...(process?.qcTemplateIds ?? [])],
    machineId: undefined, machine: '', expectedInput: undefined, expectedOutput: undefined,
  };
}

export function stepMachines(step: JobProductionStage, machines: Machine[]) {
  return machines.filter(machine => machine.active && machine.department === step.department &&
    (step.processId ? machine.processIds?.includes(step.processId) : !machine.processIds?.length));
}
