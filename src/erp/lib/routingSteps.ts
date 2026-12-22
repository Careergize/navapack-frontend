import type { JobProductionStage } from '../types';
import type { Machine } from '../context/ModelsContext';

export const sequenceSteps = (steps: JobProductionStage[]) => steps.map((step, index) => ({ ...step, sequence: index + 1 }));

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
