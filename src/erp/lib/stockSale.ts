import type { LEDSnapshot } from './led';
import type { SalesOrderItem } from '@erp/types';
export function stockSalePricing(customerType: string, items: SalesOrderItem[], taxRate: number | undefined, taxMode: 'inclusive' | 'exclusive'): { items: SalesOrderItem[]; taxRate: number; taxMode: 'inclusive' | 'exclusive' } {
  const eligibleItems = customerType === 'B2B' ? items : items.map(({ led: _led, ledSnapshot: _snapshot, ...item }) => item);
  return { items: eligibleItems, taxRate: taxRate ?? 0, taxMode };
}
export interface StockSaleSnapshot {
  payment?: { kind: 'cash' | 'credit'; fx: string; cashAccount?: string; salesLedger?: string; seller: string; sellerAddress: string; sellerTax: string; email: string; contact: string; billingAddress: string; buyerTax: string };
  id: string; orderNumber: string; customerName: string; customerType: string;
  marketingPersonName: string; requisitionOrder: string; currency: string;
  taxRate: number; taxMode: 'inclusive' | 'exclusive'; subtotal: number; discount: number;
  vat: number; led: number; total: number;
  lines: { itemId: string; productId: string; description: string; quantity: number; unit: string; rate: number; amount: number; ledSnapshot?: LEDSnapshot }[];
}
