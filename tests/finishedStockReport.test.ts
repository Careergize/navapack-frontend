import assert from 'node:assert/strict';
import test from 'node:test';
import { finishedBalance, finishedRangeBalance, type FinishedGood, type FinishedGoodsMovement } from '../src/erp/lib/finishedGoodsData';
import { stockPeriod, stockReportDays } from '../src/erp/lib/finishedStockReport';

const product: FinishedGood = {
  id: 'variant', category: 'carrier-bags', subgroup: 'Bags', customer: '', itemDetails: 'Bags', size: '',
  brand: '', packingSize: '', openingStock: 100, openingDate: '2026-09-01', unit: 'ctn', sourceSheet: '',
  sourceRow: 1, sourceCustomer: '', customerInherited: false, sourceUnit: 'ctn', sourceClosingStock: null, dataNotes: [],
};

function movement(id: string, date: string, type: 'IN' | 'OUT', quantity: number): FinishedGoodsMovement {
  return { id, productId: product.id, date, type, quantity, unit: product.unit };
}

test('daily movement totals reconcile with monthly closing stock and the next opening', () => {
  const rows = [
    movement('one', '2026-09-28', 'IN', 20),
    movement('two', '2026-09-29', 'IN', 15),
    movement('three', '2026-09-29', 'OUT', 10),
    movement('four', '2026-09-30', 'OUT', 10),
    movement('five', '2026-10-01', 'IN', 2),
    movement('six', '2026-10-01', 'IN', 3),
    { ...movement('seven', '2026-10-02', 'IN', 10), reversalOf: 'four' },
    { ...movement('eight', '2026-10-02', 'IN', 999), unit: 'kg' },
    { ...movement('nine', '2026-10-02', 'OUT', 999), productId: 'different-variant' },
  ];
  assert.equal(finishedBalance(product, rows, '2026-09').currentStock, 115);
  const october = stockPeriod(product, rows, '2026-10-01', '2026-10-02');
  assert.equal(october.openingStock, 115);
  assert.deepEqual([...october.daily.values()], [{ IN: 5, OUT: 0 }, { IN: 10, OUT: 0 }]);
  assert.equal(october.currentStock, 130);
  assert.equal(finishedBalance(product, rows, '2026-11').openingStock, 130);
  const backdated = [...rows, movement('late', '2026-09-28', 'OUT', 2)];
  assert.equal(finishedRangeBalance(product, backdated, '2026-10-01', '2026-10-02').openingStock, 113);
  const unknown = stockPeriod({ ...product, openingStock: null }, rows, '2026-10-01', '2026-10-02');
  assert.equal(unknown.currentStock, null);
  assert.equal(unknown.stockIn, 15);
});

test('report dates include both endpoints, leap day and year boundaries', () => {
  assert.deepEqual(stockReportDays('2028-02-28', '2028-03-01'), ['2028-02-28', '2028-02-29', '2028-03-01']);
  assert.deepEqual(stockReportDays('2026-12-31', '2027-01-01'), ['2026-12-31', '2027-01-01']);
  assert.deepEqual(stockReportDays('2026-02-29', '2026-03-01'), []);
  assert.deepEqual(stockReportDays('2026-03-02', '2026-03-01'), []);
  assert.deepEqual(stockReportDays('2026-01-01', '2027-01-02'), []);
});
