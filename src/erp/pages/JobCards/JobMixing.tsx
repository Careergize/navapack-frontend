import type { ProductMix } from '@erp/lib/productPricing';

export type CostingProductOption = { mix: ProductMix; version: number };
export type JobMixingSnapshot = CostingProductOption & { basis: 'kg' | 'actualKg'; outputKG: number; materialLinks: Record<string, string>; priceRecord?: import('@erp/lib/productPricing').ProductPriceRecord; priceVersion?: number };
export const costingProductName = (mix: ProductMix) => `${mix.product}${mix.colour ? ` - ${mix.colour}` : ''}`;

export function JobMixing({ mix }: { mix: ProductMix; quantity?: number; outputKG?: number; basis?: 'kg' | 'actualKg' }) {
  return <section className="space-y-2" aria-label="Product mixing"><h3 className="font-semibold">Product mixing · {costingProductName(mix)}</h3>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Material</th><th className="p-2">Actual recipe (kg)</th></tr></thead>
      <tbody>{mix.lines.map(row => <tr key={row.id}><td className="p-2">{row.item}</td><td className="p-2">{row.actualKg ?? 'Not recorded'}</td></tr>)}</tbody>
      <tfoot><tr><th className="p-2">Recipe total</th><td className="p-2">{mix.lines.some(row => row.actualKg == null) ? 'Incomplete' : `${mix.lines.reduce((sum, row) => sum + (row.actualKg ?? 0), 0)} kg`}</td></tr></tfoot></table></div>
  </section>;
}
