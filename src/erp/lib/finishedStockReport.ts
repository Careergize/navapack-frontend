import type { FinishedGood, FinishedGoodsMovement } from './finishedGoodsData';

export const stockQuantity = (value: number) => Math.round(value * 1e6) / 1e6;

export function movementsByProduct(movements: FinishedGoodsMovement[]) {
  const indexed = new Map<string, FinishedGoodsMovement[]>();
  for (const movement of movements) {
    const rows = indexed.get(movement.productId);
    if (rows) rows.push(movement);
    else indexed.set(movement.productId, [movement]);
  }
  return indexed;
}

export function stockPeriod(product: Pick<FinishedGood, 'id' | 'unit' | 'openingStock' | 'openingDate'>,
  movements: Pick<FinishedGoodsMovement, 'productId' | 'unit' | 'date' | 'type' | 'quantity'>[], from?: string, to?: string) {
  let earlier = 0;
  let stockIn = 0;
  let stockOut = 0;
  const daily = new Map<string, { IN: number; OUT: number }>();
  for (const movement of movements) {
    if (movement.productId !== product.id || movement.unit !== product.unit) continue;
    if (from && movement.date < from) {
      earlier += movement.type === 'IN' ? movement.quantity : -movement.quantity;
      continue;
    }
    if (to && movement.date > to) continue;
    if (movement.type === 'IN') stockIn += movement.quantity;
    else stockOut += movement.quantity;
    if (from && to) {
      const totals = daily.get(movement.date) ?? { IN: 0, OUT: 0 };
      totals[movement.type] += movement.quantity;
      daily.set(movement.date, totals);
    }
  }
  const openingStock = product.openingStock === null || (from && from < product.openingDate) || (to && from && to < from)
    ? null : stockQuantity(product.openingStock + earlier);
  return {
    openingStock,
    stockIn: stockQuantity(stockIn),
    stockOut: stockQuantity(stockOut),
    currentStock: product.openingStock === null || (to && to < product.openingDate) || (from && to && to < from)
      ? null : stockQuantity(product.openingStock + earlier + stockIn - stockOut),
    daily,
  };
}

function parseDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}

export function stockReportDays(from: string, to: string) {
  const start = parseDay(from);
  const end = parseDay(to);
  const days = (end - start) / 86400000 + 1;
  if (!Number.isFinite(days) || days < 1 || days > 366) return [];
  return Array.from({ length: days }, (_, index) => new Date(start + index * 86400000).toISOString().slice(0, 10));
}
