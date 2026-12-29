export function deliveryVat(amount: string, rate: string, enabled: boolean, inclusive: boolean) {
  const entered = Number(amount);
  const percent = enabled ? Number(rate) : 0;
  if (!amount.trim() || !Number.isFinite(entered) || entered < 0 || entered > 1e12
    || (enabled && !rate.trim()) || !Number.isFinite(percent) || percent < 0 || percent > 100) return null;
  const cents = Math.round((entered + Number.EPSILON) * 100);
  const net = inclusive ? Math.round(cents / (1 + percent / 100)) : cents;
  const tax = inclusive ? cents - net : Math.round(net * percent / 100);
  return { net: net / 100, tax: tax / 100, total: (net + tax) / 100 };
}
