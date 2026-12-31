import type { ProductMix } from '@erp/lib/productPricing';

export type CostingProductOption = { mix: ProductMix; version: number };
export type JobMixingSnapshot = CostingProductOption & { basis: 'kg' | 'actualKg'; outputKG: number; materialLinks: Record<string, string>; priceRecord?: import('@erp/lib/productPricing').ProductPriceRecord; priceVersion?: number };
export const costingProductName = (mix: ProductMix) => `${mix.product}${mix.colour ? ` - ${mix.colour}` : ''}`;

export function JobMixing({ mix, quantity, outputKG, basis = 'actualKg' }: {
  mix: ProductMix; quantity?: number; outputKG?: number; basis?: 'kg' | 'actualKg';
}) {
  const multiplier = quantity != null && outputKG && outputKG > 0 ? quantity / outputKG : 1;
  const displayKg = (value: number) => value.toLocaleString('en-UG', { maximumFractionDigits: 6 });
  const total = mix.lines.reduce((sum, row) => sum + (row[basis] ?? 0), 0);
  return <section className="space-y-2" aria-label="Product mixing">
    <h3 className="font-semibold">Product mixing ? {costingProductName(mix)}</h3>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>
      <th className="p-2">Material</th><th className="p-2">Recipe quantity (kg)</th>
    </tr></thead><tbody>{mix.lines.map(row => <tr key={row.id}>
      <td className="p-2">{row.item}</td><td className="p-2">{row[basis] == null ? 'Not recorded' : displayKg(row[basis]! * multiplier)}</td>
    </tr>)}</tbody><tfoot><tr>
      <th className="p-2">Recipe total</th><td className="p-2">{mix.lines.some(row => row[basis] == null) ? 'Incomplete' : `${displayKg(total * multiplier)} kg`}</td>
    </tr></tfoot></table></div>
  </section>;
}
