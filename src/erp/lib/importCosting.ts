export type ImportSettings = {
  exchangeRate: number;
  bagWeight: number;
  iflPercent: number | null;
  ledtUgxPerKg?: number | null;
  vatPercent?: number | null;
  exciseUsdPerMT: number;
  transportUsd: number;
  transportWeightKg: number;
  offloadingUgxPerBag: number;
  bagPriceBasis: 'landed' | 'cfr';
};
export type ImportPrice = { id: string; description: string; quantityMT: number; usdPerMT: number; settings?: ImportSettings };

export function calculateImportPrice(row: ImportPrice, settings: ImportSettings) {
  const inputs = [row.quantityMT, row.usdPerMT, settings.exchangeRate, settings.bagWeight, settings.iflPercent ?? 0, settings.ledtUgxPerKg ?? 0, settings.vatPercent ?? 0, settings.exciseUsdPerMT, settings.transportUsd, settings.transportWeightKg, settings.offloadingUgxPerBag];
  if (inputs.some(value => !Number.isFinite(value) || value < 0) || row.quantityMT <= 0 || settings.exchangeRate <= 0 || settings.bagWeight <= 0 || settings.transportWeightKg <= 0) throw new Error('Enter valid prices and positive quantities, exchange rate and weights.');
  const cfrUgxMT = row.usdPerMT * settings.exchangeRate;
  const cfrUgxKg = cfrUgxMT / 1000;
  const ifl = cfrUgxKg * (settings.iflPercent ?? 0) / 100;
  const excise = settings.exciseUsdPerMT * settings.exchangeRate / 1000;
  const transport = settings.transportUsd * settings.exchangeRate / settings.transportWeightKg;
  const quantityKg = row.quantityMT * 1000;
  const offloading = (quantityKg / settings.bagWeight * settings.offloadingUgxPerBag) / quantityKg;
  const ledt = settings.ledtUgxPerKg ?? 0;
  const chargesKg = ifl + excise + transport + offloading + ledt;
  const netVatKg = cfrUgxKg + chargesKg;
  const landedMT = netVatKg * 1000;
  const bagUgx = (settings.bagPriceBasis === 'cfr' ? cfrUgxKg : netVatKg) * settings.bagWeight;
  const bagUsd = bagUgx / settings.exchangeRate;
  const vatKg = netVatKg * (settings.vatPercent ?? 0) / 100;
  const grossKg = netVatKg + vatKg;
  const result = { ledt, vatKg, grossKg, cfrUgxMT, cfrUgxKg, ifl, excise, transport, offloading, chargesKg, landedMT, bagUsd, bagUgx, netVatKg };
  if (Object.values(result).some(value => !Number.isFinite(value))) throw new Error('These values exceed the calculation limits.');
  return result;
}
