import type { LEDSnapshot } from './led';
import { roundMoney } from './customCosting';
export type TaxMode = 'inclusive' | 'exclusive';
export const COMMERCIAL_ROUNDING = 'Round each line and monetary subtotal/tax/total to 2 decimals; preserve entered unit-price precision.';
export interface CommercialTotals { led?: number; ledTax?: number; subtotal: number; subtotalBeforeTax: number; discount: number; discountBeforeTax: number; taxableAmount: number; tax: number; total: number }
export function calculateCommercialTotals(lines: { quantity: number; unitPrice: number; vatApplicable?: boolean; ledSnapshot?: LEDSnapshot }[], discount: number, taxRate: number, mode: TaxMode): CommercialTotals {
  if (!['inclusive', 'exclusive'].includes(mode) || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100 || !Number.isFinite(discount) || discount < 0 || lines.some(l => !Number.isFinite(l.quantity) || l.quantity <= 0 || !Number.isFinite(l.unitPrice) || l.unitPrice < 0)) throw new Error('Complete positive quantities, nonnegative prices/discount and valid tax treatment.');
  const subtotal = roundMoney(lines.reduce((sum, l) => sum + roundMoney(l.quantity * l.unitPrice), 0));
  discount = roundMoney(discount);
  if (!Number.isFinite(subtotal) || discount > subtotal) throw new Error('Discount exceeds subtotal or amounts exceed the supported range.');
  const basis = roundMoney(subtotal - discount), factor = 1 + taxRate / 100;
  const taxableSubtotal = roundMoney(lines.reduce((sum, line) => sum + (line.vatApplicable === false ? 0 : roundMoney(line.quantity * line.unitPrice)), 0));
  const taxableBasis = subtotal ? roundMoney(basis * taxableSubtotal / subtotal) : 0;
  const taxableAmount = mode === 'inclusive' ? roundMoney(taxableBasis / factor) : taxableBasis;
  const tax = mode === 'inclusive' ? roundMoney(taxableBasis - taxableAmount) : roundMoney(taxableAmount * taxRate / 100);
  const led = roundMoney(lines.reduce((sum,l)=>sum+(l.ledSnapshot?.selectedAmount??0),0));
  const ledTax = roundMoney(lines.reduce((sum,l)=>sum+(l.vatApplicable !== false && l.ledSnapshot?.vatOnLED?l.ledSnapshot.selectedAmount*taxRate/100:0),0));
  const totalBeforeLED = mode === 'inclusive' ? basis : roundMoney(basis + tax);
  const total=roundMoney(totalBeforeLED+led+ledTax);
  const subtotalBeforeTax = mode === 'inclusive' ? roundMoney(taxableSubtotal / factor + subtotal - taxableSubtotal) : subtotal;
  if (![taxableAmount, tax, total].every(Number.isFinite)) throw new Error('Unsupported monetary range.');
  return { subtotal, subtotalBeforeTax, discount, discountBeforeTax: roundMoney(subtotalBeforeTax - (basis - (mode === 'inclusive' ? tax : 0))), taxableAmount:roundMoney(taxableAmount+lines.reduce((sum,l)=>sum+(l.vatApplicable !== false && l.ledSnapshot?.vatOnLED?l.ledSnapshot.selectedAmount:0),0)), tax:roundMoney(tax+ledTax), total, ...(lines.some(l=>l.ledSnapshot)?{led,ledTax}: {}) };
}
