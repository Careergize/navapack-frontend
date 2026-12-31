import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { JobProductionStage } from '../src/erp/types';
import { selectStepDepartment, selectStepProcess, selectStepMachine, sequenceSteps, stepMachines, resolveStepProcess, selectRoutingDepartment, removeRoutingDepartment } from '../src/erp/lib/routingSteps';
import { validateRouting } from '../src/erp/lib/productionRouting';

const step = (id: string, name = ''): JobProductionStage => ({ id, name, department: 'Printing', sequence: 1, required: true, kind: 'production', status: 'Pending', inputQuantity: null, outputQuantity: null, wasteQuantity: null, inputUnit: 'kg', outputUnit: 'kg', wasteUnit: 'kg', operator: '', remarks: '' });
const print = { ...step('process-print', 'Printing'), instructions: 'Print artwork' };
const cut = { ...step('process-cut', 'Cutting'), department: 'Bag Making', outputUnit: 'pcs' };

test('department ticks create steps in selection order and preserve configured routes', () => {
  let id = 0;
  const create = () => ({ ...step(String(++id)), department: '', inputUnit: '', outputUnit: '', wasteUnit: '' });
  let route = [create()];
  route = selectRoutingDepartment(route, 'Extrusion', create);
  route = selectRoutingDepartment(route, 'Printing', create);
  route = selectRoutingDepartment(route, 'Bag Making', create);
  assert.deepEqual(route.map(s => [s.sequence, s.department]), [[1, 'Extrusion'], [2, 'Printing'], [3, 'Bag Making']]);
  const configured = { ...route[1], name: 'Print', machine: 'Printer 1' };
  route[1] = configured;
  assert.equal(selectRoutingDepartment(route, 'printing', create), route);
  assert.deepEqual(removeRoutingDepartment(route, 'Extrusion').map(s => [s.sequence, s.department]), [[1, 'Printing'], [2, 'Bag Making']]);
  assert.equal(removeRoutingDepartment(route, 'Extrusion')[0].machine, 'Printer 1');
});

test('each step selects its own process without copying the reusable process ID or machine', () => {
  const chosen = selectStepProcess({ ...step('occurrence-1'), machineId: 'extruder', machine: 'Extruder' }, print);
  assert.equal(chosen.id, 'occurrence-1');
  assert.equal(chosen.processId, print.id);
  assert.equal(chosen.name, 'Printing');
  assert.equal(chosen.machineId, undefined);
  assert.equal(chosen.machine, '');
  assert.equal(chosen.instructions, 'Print artwork');
  assert.equal(print.id, 'process-print');
});

test('changing department clears stale process and machine selections only on that step', () => {
  const original = { ...selectStepProcess(step('one'), print), machineId: 'printer', machine: 'Printer' };
  const changed = selectStepDepartment(original, 'Bag Making');
  assert.equal(changed.department, 'Bag Making');
  assert.equal(changed.processId, undefined);
  assert.equal(changed.machineId, undefined);
  assert.equal(changed.name, '');
  assert.deepEqual(selectStepDepartment(original, 'Printing'), original);
  assert.equal(original.machineId, 'printer');
});

test('machine choices follow explicit process assignments and active status', () => {
  const machines = [
    { id: 'printer', name: 'Printer', department: 'Printing', type: 'printer', active: true, processIds: [print.id] },
    { id: 'wrong-process', name: 'Other', department: 'Printing', type: 'other', active: true, processIds: [cut.id] },
    { id: 'wrong-department', name: 'Other department', department: 'Bag Making', type: 'other', active: true, processIds: [print.id] },
    { id: 'inactive', name: 'Inactive', department: 'Printing', type: 'printer', active: false, processIds: [print.id] },
    { id: 'general', name: 'General', department: 'Printing', type: 'general', active: true },
  ];
  assert.deepEqual(stepMachines(selectStepProcess(step('one'), print), machines).map(m => m.id), ['printer', 'wrong-department', 'general']);
  assert.deepEqual(stepMachines(step('custom'), machines).map(m => m.id), ['printer', 'wrong-process', 'inactive', 'general'].filter(id => id !== 'inactive'));
});

test('selecting a department machine links its unique process', () => {
  const machine = { id: 'printer', name: 'Printer', department: 'Printing', type: 'printer', active: true, processIds: [print.id] };
  const selected = selectStepMachine(step('one'), machine, [print, cut]);
  assert.equal(selected.processId, print.id);
  assert.equal(selected.machineId, machine.id);
  assert.throws(() => selectStepMachine(step('one'), { ...machine, processIds: [print.id, 'other'] }, [print, { ...print, id: 'other' }]));
});

test('legacy names resolve only to an unambiguous process in the selected department', () => {
  const legacy = { ...step('one', ' printing '), department: 'PRINTING' };
  assert.equal(resolveStepProcess(legacy, [print, cut])?.id, print.id);
  assert.equal(resolveStepProcess(legacy, [print, { ...print, id: 'another' }]), undefined);
  assert.equal(resolveStepProcess({ ...legacy, department: 'Extrusion' }, [print]), undefined);
  assert.equal(resolveStepProcess({ ...legacy, processId: cut.id }, [print, cut])?.id, cut.id);
});

test('legacy machine assignments compare numeric and string IDs', () => {
  const machines = [{ id: 'm', name: 'Press', department: 'Printing', type: '', active: true, processIds: [12 as unknown as string] }];
  assert.deepEqual(stepMachines({ ...step('one'), processId: '12' }, machines).map(m => m.id), ['m']);
});

test('reordering, removing and repeating processes preserves each occurrence and selected machine in the saved route', () => {
  const first = { ...selectStepProcess(step('one'), print), machineId: 'printer-a', machine: 'Printer A' };
  const second = { ...selectStepProcess(step('two'), cut), machineId: 'cutter', machine: 'Cutter' };
  const repeated = { ...selectStepProcess(step('three'), print), machineId: 'printer-b', machine: 'Printer B' };
  const route = sequenceSteps([second, repeated, first]);
  validateRouting(route);
  const payload = JSON.parse(JSON.stringify({ jobRouting: route }));
  assert.deepEqual(payload.jobRouting.map(s => [s.sequence, s.id, s.processId, s.machineId]), [
    [1, 'two', cut.id, 'cutter'], [2, 'three', print.id, 'printer-b'], [3, 'one', print.id, 'printer-a'],
  ]);
  assert.deepEqual(sequenceSteps(route.filter(s => s.id !== 'three')).map(s => s.sequence), [1, 2]);
});

test('incomplete steps, empty routes and routes without required production cannot be submitted', () => {
  assert.throws(() => validateRouting([]));
  assert.throws(() => validateRouting([step('one')]));
  assert.throws(() => validateRouting([{ ...print, required: false }]));
  assert.throws(() => validateRouting([{ ...print, inputUnit: '' }]));
  assert.doesNotThrow(() => validateRouting([selectStepProcess(step('one'), print), { ...selectStepProcess(step('two'), cut), sequence: 2 }]));
});
