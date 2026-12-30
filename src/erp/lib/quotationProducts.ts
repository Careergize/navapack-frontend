import { finishedGoodLabel, type FinishedGood } from './finishedGoodsData';
import type { Quotation, QuotationLine } from './quotations';

export interface QuotationProductEntry {
  ownerId: string;
  draft: Quotation;
  lineId: string;
  newCustomer: boolean;
  customerKey: string;
  selectedLedger: string;
  product?: FinishedGood;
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
