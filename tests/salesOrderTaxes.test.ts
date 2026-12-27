import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSalesOrder, validateOrder, type SalesOrderDraft } from '../src/erp/lib/salesOrders';
import { calculateConfiguredLED, type LEDInput } from '../src/erp/lib/led';
import { calculateCommercialTotals } from '../src/erp/lib/commercialPricing';

function draft(customerType: 'B2B' | 'B2C', inclusive = false, vatOnLED = true): SalesOrderDraft {
  const led: LEDInput = { applies: true, percentageBase: 'net-selling', eligibleWeightKG: 10, usdToUGX: 3700, fxDate: '2026-12-21', vatOnLED, conversion: { productId: 'product-1', originalQuantity: 10, originalUnit: 'kg', convertedKG: 10 } };
  return { customerName: 'Customer', marketingPersonName: 'Representative', customerType, date: '2026-12-21', requisitionOrder: '', currency: 'UGX', taxRate: 18,
    commercialPricing: { taxMode: inclusive ? 'inclusive' : 'exclusive', discount: 0, roundingPolicy: 'Round to 2 decimals.' },
    items: [{ id: 'line-1', itemId: 'product-1', itemName: 'Bags', fulfillmentSource: 'stock', quantity: 10, unit: 'kg', unitPrice: inclusive ? 1180 : 1000, totalPrice: inclusive ? 11800 : 10000, led, ledSnapshot: calculateConfiguredLED(led, 10000, undefined, 'UGX') }] };
}

test('B2B and B2C Sales Orders both retain VAT, LED and their complete order total', () => {
  for (const customerType of ['B2B', 'B2C'] as const) {
    const input = draft(customerType);
    assert.deepEqual(validateOrder(input), {});
    const order = buildSalesOrder(input, []);
    assert.equal(order.taxRate, 18);
    assert.equal(order.items![0].ledSnapshot!.selectedAmount, 2590);
    assert.equal(order.orderTotal, 14856.2);
    const totals = calculateCommercialTotals(order.items!, 0, order.taxRate!, 'exclusive');
    assert.equal(totals.led, 2590);
    assert.equal(totals.tax, 2266.2);
    assert.equal(totals.total, order.orderTotal);
  }
});

test('inclusive prices do not add VAT twice and VAT on LED remains selectable', () => {
  assert.equal(buildSalesOrder(draft('B2C', true), []).orderTotal, 14856.2);
  assert.equal(buildSalesOrder(draft('B2C', true, false), []).orderTotal, 14390);
});

test('turning off VAT preserves LED and changing quantity invalidates a stale LED snapshot', () => {
  const input = draft('B2C');
  input.taxRate = 0;
  assert.equal(buildSalesOrder(input, []).orderTotal, 12590);
  input.items[0].quantity = 20;
  assert.ok(validateOrder(input)['0.led']);
  assert.throws(() => buildSalesOrder(input, []));
});

 test('item VAT checkboxes support mixed exclusive and inclusive prices with independent LED', () => {
  const lines = [{ quantity: 1, unitPrice: 100, vatApplicable: true }, { quantity: 1, unitPrice: 100, vatApplicable: false }];
  assert.equal(calculateCommercialTotals(lines, 0, 18, 'exclusive').total, 218);
  assert.equal(calculateCommercialTotals(lines, 20, 18, 'exclusive').total, 196.2);
  lines[0].unitPrice = 118;
  assert.equal(calculateCommercialTotals(lines, 0, 18, 'inclusive').tax, 18);
  assert.equal(calculateCommercialTotals(lines, 21.8, 18, 'inclusive').total, 196.2);
  const led = draft('B2B').items[0].ledSnapshot;
  const onlyLED = [{ quantity: 10, unitPrice: 1000, vatApplicable: false, ledSnapshot: led }];
  const totals = calculateCommercialTotals(onlyLED, 0, 18, 'exclusive');
  assert.equal(totals.tax, 0);
  assert.equal(totals.led, 2590);
  assert.equal(totals.total, 12590);
 });
