import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usdRateAt, masterExchangeRate } from '../src/erp/lib/exchangeRates';
import type { ExchangeRate } from '../src/erp/types';

const rate = (id: string, date: string, value: number, extra = {}): ExchangeRate => ({ id, date, rate: value, currency: 'USD', enteredBy: 'Accounts', ...extra });
test('selects the effective USD rate and last same-day correction without mutating history', () => {
  const rates = [rate('1','2026-12-01',3700), rate('2','2026-12-21',3750), rate('3','2026-12-01',3720)];
  assert.equal(usdRateAt(rates,'2026-12-20')?.id,'3');
  assert.equal(usdRateAt(rates,'2026-12-21')?.id,'2');
  assert.equal(usdRateAt(rates,'2026-11-30'),undefined);
  assert.equal(rates[0].rate,3700);
});
test('ignores invalid rates and different currency pairs', () => {
  const rates = [rate('1','2026-12-01',0),rate('2','2026-12-01',Infinity),rate('3','2026-12-01',20,{targetCurrency:'NGN'}),rate('4','2026-02-30',3700),rate('5','2026-12-01',3700,{currency:'NGN'})];
  assert.equal(usdRateAt(rates,'2026-12-21'),undefined);
});
test('uses direct or reciprocal USD/UGX rates, identity for same currency, and no invented fallback', () => {
  const rates=[rate('1','2026-12-01',4000)];
  assert.equal(masterExchangeRate(rates,'USD','UGX','2026-12-21'),'4000');
  assert.equal(masterExchangeRate(rates,'UGX','USD','2026-12-21'),'0.00025');
  assert.equal(masterExchangeRate([],'UGX','UGX','2026-12-21'),'1');
  assert.equal(masterExchangeRate(rates,'USD','UGX','2026-11-30'),'');
  assert.equal(masterExchangeRate(rates,'NGN','UGX','2026-12-21'),'');
});
