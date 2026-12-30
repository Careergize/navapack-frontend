import { finishedBalance, type FinishedGood, type FinishedGoodsMovement } from './finishedGoodsData';
import type { SalesOrderItem } from '@erp/types';

// Only confirmed zero-stock manufacturing lines may be sent to production.
export function jobCardEligibleItems(items: SalesOrderItem[], products: FinishedGood[], movements: FinishedGoodsMovement[]) {
  return items.filter(item => {
    if (item.fulfillmentSource !== 'manufacturing') return false;
    if (!item.itemId) return !!item.modelId;
    const product = products.find(p => p.id === item.itemId && p.unit === item.unit);
    return !!product && finishedBalance(product, movements).currentStock === 0;
  });
}
