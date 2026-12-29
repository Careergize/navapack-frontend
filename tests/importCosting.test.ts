import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateImportPrice, type ImportSettings } from '../src/erp/lib/importCosting';

const settings: ImportSettings = {
  exchangeRate: 4600, bagWeight: 25, iflPercent: null, ledtUgxPerKg: null, vatPercent: null,
  exciseUsdPerMT: 0, transportUsd: 0, transportWeightKg: 25000, offloadingUgxPerBag: 0, bagPriceBasis: 'landed',
};
const row = { id: 'fixture', description: 'Grade', quantityMT: 25, usdPerMT: 1000 };

test('blank IFL, LEDT and VAT leave the other charges and base price intact', () => {
  const result = calculateImportPrice(row, settings);
  assert.equal(result.netVatKg, 4600);
  assert.equal(result.grossKg, 4600);
  assert.equal(result.ifl + result.ledt + result.vatKg, 0);
});

test('a new row exchange rate and taxes do not alter an earlier saved row', () => {
  const prior = { ...row, settings: { ...settings } };
  const result = calculateImportPrice(row, { ...settings, exchangeRate: 5000, iflPercent: 2, ledtUgxPerKg: 100, vatPercent: 18 });
  assert.equal(result.netVatKg, 5200);
  assert.equal(result.vatKg, 936);
  assert.equal(calculateImportPrice(prior, prior.settings).netVatKg, 4600);
});
