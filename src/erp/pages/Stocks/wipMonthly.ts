export type WipGroup = 'Virgin' | 'Reprocessed';
export type WipDetail = { size: string; customer: string; quantities: Record<string, string> };
export type WipDraft = {
  asOf: string; group: WipGroup; unit: string; version: number;
  details: WipDetail[]; rates: Record<string, string | null>;
};
export type WipSnapshot = WipDraft & {
  id: number; month: string; totalQuantity: string; totalValue: string;
  summary: { category: string; quantity: string; cop: string | null; total: string | null }[];
};

export const virginCategories = [
  'Clear Plain / LD', 'Clear Plain / HD', 'Clear Plain / PP',
  'Color Plain / LD', 'Color Plain / HD',
  'Clear Printed / LD', 'Clear Printed / HD', 'Clear Printed / PP',
  'Color Printed / LD', 'Color Printed / HD',
];
export const rpCategories = ['HD-Black', 'HD-White', 'HD-Blue', 'HD-Green', 'HD-Brown', 'LD-Black', 'LD-Clear'];
export const blankDetail = (): WipDetail => ({ size: '', customer: '', quantities: {} });
export const blankRates = (group: WipGroup) => Object.fromEntries(
  (group === 'Virgin' ? virginCategories : rpCategories).map(key => [key, null]));
