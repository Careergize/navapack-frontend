import type { FinishedReceiptPricing } from './finishedGoodsData';

export type SavedReceiptSettings = { averageWeight?: string | number | null; unitPrice?: string | number | null };
export type ReceiptDefaults = { kgPerCarton?: number; unitPrice?: number; currency: string };

/** Receipt entry uses a price per kg; the saved finished-goods price is per inventory unit. */
export function finishedReceiptDefaults(unit: string, settings: SavedReceiptSettings | undefined, previous?: FinishedReceiptPricing): ReceiptDefaults {
  const number = (value: unknown) => value === '' || value == null || !Number.isFinite(Number(value)) || Number(value) < 0 ? undefined : Number(value);
  const savedWeight = number(settings?.averageWeight);
  const previousWeight = number(previous?.kgPerCarton);
  const weight = savedWeight && savedWeight > 0 ? savedWeight : previousWeight && previousWeight > 0 ? previousWeight : undefined;
  const price = number(settings?.unitPrice);
  const normalized = unit.trim().toLowerCase();
  if (price !== undefined && (normalized === 'kg' || (normalized === 'ctn' && weight))) {
    return { kgPerCarton: weight, unitPrice: normalized === 'kg' ? price : price / weight!, currency: 'UGX' };
  }
  const previousPrice = number(previous?.unitPrice);
  if (previousPrice !== undefined && previous?.currency && (previous.priceBasis === 'kg' || normalized === 'kg' || previousWeight)) {
    return { kgPerCarton: weight, unitPrice: previous.priceBasis === 'kg' || normalized === 'kg' ? previousPrice : previousPrice / previousWeight!, currency: previous.currency };
  }
  return { kgPerCarton: weight, currency: 'UGX' };
}
