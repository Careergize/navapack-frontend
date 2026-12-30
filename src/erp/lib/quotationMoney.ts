import { wholeNumberInWords } from './invoices';

export function formatQuotationMoney(amount: number, currency: string, maximumFractionDigits = 2) {
  return `${currency} ${amount.toLocaleString('en-UG', { maximumFractionDigits })}`;
}

export function quotationAmountInWords(amount: number, currency: string) {
  const [whole, fraction] = amount.toFixed(2).split('.').map(Number);
  const unit = currency === 'UGX' ? (whole === 1 ? 'Uganda shilling' : 'Uganda shillings') : currency;
  const words = wholeNumberInWords(whole, true);
  const cents = fraction ? ` and ${wholeNumberInWords(fraction, true)} ${fraction === 1 ? 'cent' : 'cents'}` : '';
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} ${unit}${cents} only.`;
}
