import { stockPeriod } from './finishedStockReport';
import { FINISHED_GOODS_REFERENCE, FINISHED_MOVEMENTS_REFERENCE } from './finishedGoodsReference';

export type FinishedCategory = string;
export const FINISHED_CATEGORY_LABEL: Record<FinishedCategory, string> = {
  'carrier-bags': 'Carrier Bags', 'flat-bags': 'Flat Bags', packing: 'Packing',
};
export interface FinishedGood {
  id: string;
  category: FinishedCategory;
  subgroup: string;
  customer: string;
  itemDetails: string;
  size: string;
  brand: string;
  packingSize: string;
  averageWeight?: number | null;
  totalKg?: number | null;
  sellingPriceUgx?: number | null;
  sellingPricePerKgUgx?: number | null;
  pieces?: number | null; // Optional pieces per package; never converts ledger quantities.
  unit: string;
  openingStock: number | null;
  openingDate: string;
  sourceSheet: string;
  sourceRow: number;
  sourceCustomer: string;
  customerInherited: boolean;
  sourceUnit: string;
  sourceClosingStock: number | null;
  dataNotes: string[];
}
export type FinishedReceiptPricing = {
  currency: string;
  unitPrice: number;
  priceBasis?: 'kg';
  cartons?: number;
  kgPerCarton?: number;
};

export interface FinishedGoodsMovement {
  receiptPricing?: FinishedReceiptPricing;
  sale?: import('./stockSale').StockSaleSnapshot;
  goodsReceivedNoteId?: string;
  purchaseOrderId?: string;
  wipId?: string;
  quantitySnapshot?: import('./stockIntelligence').QuantitySnapshot;
  movementPurpose?: 'sale' | 'transfer' | 'waste' | 'adjustment' | 'receipt';
  id: string;
  productId: string;
  date: string;
  type: 'IN' | 'OUT';
  quantity: number;
  unit: string;
  customer?: string;
  reference?: string;
  remarks?: string;
  salesOrderId?: string;
  salesOrderItemId?: string;
  jobCardId?: string;
  manufacturingItemId?: string;
  qualityReleaseId?: string;
  stockApprovalId?: string;
  modelId?: string;
  modelName?: string;
  batch?: string;
  dispatchId?: string;
  reversalOf?: string;
  lastCorrection?: { id: string; reason: string; previousQuantity: number; previousDate: string; previousCorrectionId: string | null };
}
// TODO: Replace finished-goods mock data with backend inventory API.
export let FINISHED_GOODS = FINISHED_GOODS_REFERENCE;
export const FINISHED_MOVEMENTS = FINISHED_MOVEMENTS_REFERENCE;
export const FINISHED_BY_ID = new Map(FINISHED_GOODS.map(product => [product.id, product]));
// InventoryProvider replaces the catalog after a confirmed shared-stock load.
// Existing calculation helpers keep the same ID map for purchased variants.
export function replaceFinishedCatalog(products: FinishedGood[] = FINISHED_GOODS_REFERENCE) {
  FINISHED_GOODS = products;
  FINISHED_BY_ID.clear();
  for (const product of products) FINISHED_BY_ID.set(product.id, product);
}
export const finishedGoodName = (product: FinishedGood) => product.itemDetails || product.subgroup;
// Full identity stays visible wherever a variant is selected or referenced.
export const finishedGoodLabel = (product: FinishedGood) =>
  [finishedGoodName(product), product.size, product.brand, product.packingSize, product.customer, product.unit,
    product.dataNotes.some(note => note.startsWith('Repeated variant')) ? `Source row ${product.sourceRow}` : ''].filter(Boolean).join(' · ');
export function matchesFinishedGood(product: FinishedGood, query: string) {
  const text = [product.itemDetails, product.size, product.brand, product.packingSize, product.customer, product.subgroup, product.id].join(' ').toLowerCase();
  const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, '');
  return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word)) || normalize(text).includes(normalize(query));
}
export function finishedBalance(product: FinishedGood, movements: FinishedGoodsMovement[], month?: string) {
  if (!month) return stockPeriod(product, movements);
  const [year, monthNumber] = month.split('-').map(Number);
  const end = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  return stockPeriod(product, movements, `${month}-01`, end);
}
export function findFinishedGood(itemId: string | undefined, name: string, unit: string) {
  const byId = itemId ? FINISHED_BY_ID.get(itemId) : undefined;
  if (byId) return byId;
  const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, '');
  const matches = FINISHED_GOODS.filter(product => product.unit === unit &&
    (normalize(finishedGoodLabel(product)) === normalize(name) || normalize(product.itemDetails) === normalize(name)));
  // Never silently choose between different brands, customers or packing sizes.
  return matches.length === 1 ? matches[0] : undefined;
}

export function finishedRangeBalance(product: FinishedGood, movements: FinishedGoodsMovement[], from: string, to: string) {
  return stockPeriod(product, movements, from, to);
}
