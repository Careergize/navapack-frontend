import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import { calculateProductPrice, type ProductMix, type ProductPriceRecord } from '@erp/lib/productPricing';
import type { JobMixingSnapshot } from './JobMixing';

const format = (n: number) => n.toLocaleString('en-UG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function CostingModuleDetails({ mixId, snapshot, quantity, unit, section }: {
  mixId?: string; snapshot?: JobMixingSnapshot; quantity?: number; unit?: string; section: 'mixing' | 'costing';
}) {
  const [mixes] = useSharedEntry<ProductMix[]>('costing-mixing', []);
  const [prices] = useSharedEntry<ProductPriceRecord[]>('product-prices', []);
  const id = snapshot?.mix.id ?? mixId;
  const saved = !!snapshot?.priceRecord;
  const mix = saved ? snapshot!.mix : mixes.find(row => row.id === id) ?? snapshot?.mix;
  const price = saved ? snapshot!.priceRecord : prices.find(row => row.mixId === id);
  if (!id) return <p className="text-sm text-gray-600">Select a saved Costing product to show its mixing and pricing details.</p>;
  if (!mix) return <p className="text-sm text-amber-700">The linked Costing product is unavailable.</p>;
  if (section === 'mixing') return <div className="space-y-2">
    <p className="text-sm font-semibold">{mix.product}{mix.colour ? ' · ' + mix.colour : ''} · Costing mixing</p>
    <div className="client-job-table-wrap overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Material</th><th>Kgs</th><th>Actual mixing (kg)</th></tr></thead>
      <tbody>{mix.lines.map(line => <tr key={line.id}><td>{line.item}</td><td>{format(line.kg)}</td><td>{line.actualKg == null ? 'Not recorded' : format(line.actualKg)}</td></tr>)}</tbody></table></div>
    <p className="text-xs text-gray-600">{saved ? 'Saved Job Card source snapshot.' : 'Current saved Costing module reference.'}</p>
  </div>;
  if (!price) return <p className="text-sm text-amber-700">No saved Product Prices record exists for this mix.</p>;
  let result: ReturnType<typeof calculateProductPrice>;
  try { result = calculateProductPrice(mix, price); }
  catch (error) { return <p className="text-sm text-amber-700">{error instanceof Error ? error.message : 'Costing inputs are incomplete.'}</p>; }
  return <div className="space-y-3">
    <p className="text-sm font-semibold">{mix.product} · Product Prices (UGX)</p>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>
      {['Material', 'Pricing kg / 100 kg', 'Price / kg', 'VAT / kg', 'Total / 100 kg'].map(h => <th key={h}>{h}</th>)}
    </tr></thead><tbody>{result.lines.map(line => <tr key={line.id}><td>{line.item}</td><td>{format(line.kg)}</td>
      <td>{format(line.priceKg)}</td><td>{format(line.vatKg)}</td><td>{format(line.total)}</td></tr>)}</tbody></table></div>
    <dl className="grid gap-2 sm:grid-cols-2">{[
      ['Material cost / kg', result.materialKg], [`Waste (${price.wastePercent}%) / kg`, result.wasteKg],
      ['Overheads / kg', price.overheadKg], ['Production cost / kg', result.productionKg],
    ].map(([label, amount]) => <div key={label} className="flex justify-between gap-3 border-b py-1"><dt>{label}</dt><dd>{format(Number(amount))}</dd></div>)}</dl>
    {unit === 'kg' && quantity != null && quantity > 0 && <p className="text-sm font-semibold">Costing reference for {format(quantity)} kg: UGX {format(result.productionKg * quantity)}</p>}
    <p className="text-xs text-gray-600">{saved ? 'Saved Job Card source snapshot.' : 'Current saved Costing module reference.'} Values follow Product Prices calculations. The Job Card’s approved costing and issued quantities remain separate.</p>
  </div>;
}
