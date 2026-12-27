import { api } from './api';
import type { JobProductionStage } from '@erp/types';

export interface InventoryMachine {
  id: string; name: string; department: string; departmentId?: string; type: string; processIds: string[]; active: boolean;
  notes?: string; serviceStatus?: string;
}
export interface MachineRegister {
  machines: InventoryMachine[]; processes: JobProductionStage[]; canAdd: boolean; canEdit: boolean;
  departments?: { id: string; name: string }[];
  canDelete?: boolean; canAddProcess?: boolean; canEditProcess?: boolean;
}
export async function fetchMachines() {
  return (await api.get<MachineRegister>('/machines/', { timeout: 15000 })).data;
}
type MachineFields = Omit<InventoryMachine, 'id' | 'serviceStatus'>;

export async function saveMachine(machine: MachineFields) {
  return (await api.post<InventoryMachine>('/machines/', machine, { timeout: 15000 })).data;
}

export async function updateMachine(id: string, changes: Partial<MachineFields>) {
  return (await api.patch<InventoryMachine>(`/machines/${id}/`, changes, { timeout: 15000 })).data;
}

export async function deleteMachine(id: string) {
  await api.delete(`/machines/${id}/`, { timeout: 15000 });
}
