import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishedReceiptDefaults } from '../src/erp/lib/finishedReceiptDefaults';

test('loads carton weight and converts the selected item price to price per kg', () => {
  const value=finishedReceiptDefaults('ctn',{averageWeight:7.2,unitPrice:76000});
  assert.equal(value.kgPerCarton,7.2);
  assert.equal(value.unitPrice,76000/7.2);
  assert.equal(value.currency,'UGX');
  assert.ok(Math.abs(10*value.kgPerCarton!*value.unitPrice!-760000)<0.000001);
});
test('switching items loads their own values and does not reuse missing values', () => {
  assert.deepEqual(finishedReceiptDefaults('ctn',{averageWeight:9.5,unitPrice:113000}),{kgPerCarton:9.5,unitPrice:113000/9.5,currency:'UGX'});
  assert.deepEqual(finishedReceiptDefaults('ctn',undefined),{kgPerCarton:undefined,currency:'UGX'});
});
test('kg prices stay per kg, including an explicitly saved zero price', () => {
  assert.equal(finishedReceiptDefaults('kg',{averageWeight:1,unitPrice:13500}).unitPrice,13500);
  assert.equal(finishedReceiptDefaults('kg',{unitPrice:0}).unitPrice,0);
});
test('missing master inputs fall back to the same item latest receipt without mixing currencies', () => {
  const previous={currency:'USD',unitPrice:20,kgPerCarton:5};
  assert.deepEqual(finishedReceiptDefaults('ctn',{},previous),{kgPerCarton:5,unitPrice:4,currency:'USD'});
  assert.deepEqual(finishedReceiptDefaults('ctn',{averageWeight:6,unitPrice:60000},previous),{kgPerCarton:6,unitPrice:10000,currency:'UGX'});
  assert.deepEqual(finishedReceiptDefaults('ctn',{}, {...previous,priceBasis:'kg'}),{kgPerCarton:5,unitPrice:20,currency:'USD'});
});
