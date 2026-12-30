import { finishedGoodLabel, finishedGoodName, type FinishedGood } from './finishedGoodsData';
import type { Quotation, QuotationLine } from './quotations';

export interface QuotationProductEntry {
  ownerId: string;
  draft: Quotation;
  lineId: string;
  newCustomer: boolean;
  customerKey: string;
  selectedLedger: string;
  product?: QuotationVariant;
}

export interface WipVariant {
  id: string;
  code: string;
  size: string;
  grade: string;
  finish: string;
  unit: string;
  stage: string;
}

export type QuotationVariant =
  | { kind: 'finished'; item: FinishedGood }
  | { kind: 'wip'; item: WipVariant };

export function quotationVariantLabel(variant: QuotationVariant) {
  if (variant.kind === 'finished') return finishedGoodLabel(variant.item);
  const { code, size, grade, finish, unit } = variant.item;
  return [code, size, grade, finish, unit].filter(Boolean).join(' · ');
}

export function quotationVariantName(variant: QuotationVariant) {
  return variant.kind === 'finished' ? finishedGoodName(variant.item) : variant.item.code;
}

export function matchesProductName(name: string, query: string) {
  const search = query.trim().toLowerCase();
  const productName = name.toLowerCase();
  return search.length === 1
    ? productName.split(/[^\p{L}\p{N}]+/u).some(word => word.startsWith(search))
    : productName.includes(search);
}

export function quotationProductFields(line: QuotationLine, product: FinishedGood, currency: string): Partial<QuotationLine> {
  const sellingPrice = product.sellingPriceUgx ?? (product.unit.toLowerCase() === 'kg' ? product.sellingPricePerKgUgx : undefined);
  const useSellingPrice = currency === 'UGX' && sellingPrice != null;
  return {
    productId: product.id,
    wipId: undefined,
    description: finishedGoodLabel(product),
    group: line.group,
    unit: product.unit,
    unitId: undefined,
    unitPrice: useSellingPrice ? Number(sellingPrice) : 0,
    estimateId: undefined,
    estimateRevision: undefined,
    led: undefined,
    ledSnapshot: undefined,
    manualPriceOverride: line.type === 'custom' && useSellingPrice,
  };
}

export function quotationVariantFields(line: QuotationLine, variant: QuotationVariant, currency: string): Partial<QuotationLine> {
  if (variant.kind === 'finished') return quotationProductFields(line, variant.item, currency);
  return {
    type: 'custom',
    wipId: variant.item.id,
    productId: undefined,
    description: quotationVariantLabel(variant),
    unit: variant.item.unit,
    unitId: undefined,
    unitPrice: 0,
    estimateId: undefined,
    estimateRevision: undefined,
    led: undefined,
    ledSnapshot: undefined,
    manualPriceOverride: false,
  };
}
