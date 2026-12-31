export type WipGroup = 'Virgin' | 'Reprocessed';
export type WipDetail = { size: string; customer: string; quantities: Record<string, string> };
export type CostField = 'sellingPrice' | 'vatPercent' | 'ledPercent' | 'marginPercent' | 'lessBMOH' | 'printing' | 'extruder';
export type WipCosting = Record<string, Partial<Record<CostField, string | null>>>;
export type WipDraft = {
  asOf: string; group: WipGroup; unit: string; version: number;
  details: WipDetail[]; rates: Record<string, string | null>;
  costing?: WipCosting;
};
export type WipSnapshot = WipDraft & {
  id: number; month: string; totalQuantity: string; totalValue: string;
  deletedAt?: string | null;
  summary: { category: string; quantity: string; cop: string | null; total: string | null }[];
  costSummary?: { category: string; afterVat: string; afterLed: string; marginPrice: string; copWip: string; total: string }[];
};

export const virginCategories = [
  'Clear Plain / LD', 'Clear Plain / HD', 'Clear Plain / PP',
  'Color Plain / LD', 'Color Plain / HD',
  'Clear Printed / LD', 'Clear Printed / HD', 'Clear Printed / PP',
  'Color Printed / LD', 'Color Printed / HD',
];
export const rpCategories = ['HD-Black', 'HD-White', 'HD-Blue', 'HD-Green', 'HD-Brown', 'HD-Yellow', 'HD-Clear', 'HD-Red', 'LD-Black', 'LD-Clear'];
export const blankDetail = (): WipDetail => ({ size: '', customer: '', quantities: {} });
export const blankRates = (group: WipGroup) => Object.fromEntries(
  (group === 'Virgin' ? virginCategories : rpCategories).map(key => [key, null]));
export const defaultCosting = (group: WipGroup): Partial<Record<CostField, string | null>> => ({
  sellingPrice: null, vatPercent: '18', ledPercent: '2.5', marginPercent: group === 'Virgin' ? '15' : '5',
  lessBMOH: '0', printing: '0', extruder: '0',
});
export function calculateCost(values: Partial<Record<CostField, string | null>>, quantity: number) {
  if (values.sellingPrice == null || values.sellingPrice === '') return null;
  const n = (key: CostField) => Number(values[key] || 0);
  const afterVat = n('sellingPrice') / (1 + n('vatPercent') / 100);
  const afterLed = afterVat / (1 + n('ledPercent') / 100);
  const marginPrice = afterLed / (1 + n('marginPercent') / 100);
  const copWip = marginPrice + n('extruder') - n('lessBMOH') - n('printing');
  return { afterVat, afterLed, marginPrice, copWip, total: copWip * quantity };
}
