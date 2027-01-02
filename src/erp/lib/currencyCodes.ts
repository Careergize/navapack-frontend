export interface CurrencyCode { code: string; name: string; active: boolean }
export const defaultCurrencyCodes: CurrencyCode[] = [
  { code: 'UGX', name: 'Ugandan Shilling', active: true },
  { code: 'USD', name: 'US Dollar', active: true },
];
