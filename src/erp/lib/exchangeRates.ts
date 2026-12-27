import type { ExchangeRate } from '@erp/types';

/** Same-day corrections use the last appended record; historical dates never use future rates. */
export function usdRateAt(rates: ExchangeRate[], date: string) {
  return rates.reduce<ExchangeRate | undefined>((latest, rate) =>
    rate.currency === 'USD' && (!rate.targetCurrency || rate.targetCurrency === 'UGX') &&
    Number.isFinite(rate.rate) && rate.rate > 0 && /^\d{4}-\d{2}-\d{2}$/.test(rate.date) &&
    Number.isFinite(Date.parse(rate.date)) && new Date(rate.date).toISOString().slice(0, 10) === rate.date &&
    rate.date <= date && (!latest || rate.date >= latest.date) ? rate : latest, undefined);
}

export function usesUsdMaster(from?: string, to?: string) {
  return (from === 'USD' && to === 'UGX') || (from === 'UGX' && to === 'USD');
}

export function masterExchangeRate(rates: ExchangeRate[], from: string, to: string, date: string): string {
  if (from === to) return '1';
  const rate = usdRateAt(rates, date);
  if (!rate || !usesUsdMaster(from, to)) return '';
  return String(from === 'USD' ? rate.rate : Number((1 / rate.rate).toPrecision(15)));
}
