import { useLocation, useNavigate } from 'react-router-dom';
import type { RawReceiptDraft } from '@erp/components/ui/InventoryMovementModal';
import { useState } from 'react';
import { RawMaterialPrices } from './RawMaterialPrices';
import { ImportPurchases } from './ImportPurchases';
import { Mixing } from './Mixing';
import { ProductPrices } from './ProductPrices';

export function CostingPage() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const receipt = state?.rawReceipt as RawReceiptDraft | undefined;
  if (receipt && (receipt.sourceCategory === 'IMPORTED' || receipt.sourceCategory === 'LOCAL')) {
    return <CostingForReceipt draft={receipt} onReturn={costingId => {
      navigate('/raw-materials', { replace: true, state: { rawReceipt: { ...receipt, costingId: costingId ?? receipt.costingId } } });
    }} />;
  }
  return <CostingTabs />;
}

function CostingForReceipt({ draft, onReturn }: { draft: RawReceiptDraft; onReturn: (id?: string) => void }) {
  return <section>
    <h1 className="text-2xl font-semibold text-navy">Costing</h1>
    <button type="button" className="mt-3 underline" onClick={() => onReturn()}>Back to Raw Material Stock IN</button>
    {draft.sourceCategory === 'IMPORTED' ? <ImportPurchases onCreated={onReturn} /> : <RawMaterialPrices onCreated={onReturn} />}
  </section>;
}

function CostingTabs() {
  const [tab, setTab] = useState<'rm-prices' | 'mixing' | 'product-prices'>('rm-prices');
  return (
    <div>
      <h1 className="text-2xl font-semibold text-navy">Costing</h1>
      <div role="tablist" aria-label="Costing sections" className="mt-6 inline-flex max-w-full flex-wrap gap-2 rounded-card bg-gray-100 p-2">
        {(['rm-prices', 'mixing', 'product-prices'] as const).map(value => <button
          key={value}
          id={`costing-tab-${value}`}
          type="button"
          role="tab"
          aria-selected={tab === value}
          aria-controls={`costing-panel-${value}`}
          onClick={() => setTab(value)}
          className={`rounded-full px-4 py-2 text-sm font-medium ${tab === value ? 'bg-white text-navy shadow-sm' : 'text-gray-500 hover:text-navy'}`}
        >{value === 'rm-prices' ? 'RM Prices' : value === 'mixing' ? 'Mixing' : 'Product Prices'}</button>)}
      </div>
      <div id="costing-panel-rm-prices" role="tabpanel" aria-labelledby="costing-tab-rm-prices" hidden={tab !== 'rm-prices'}>
        <RawMaterialPrices />
        <ImportPurchases />
      </div>
      <div id="costing-panel-mixing" role="tabpanel" aria-labelledby="costing-tab-mixing" hidden={tab !== 'mixing'}>
        <Mixing />
      </div>
      <div id="costing-panel-product-prices" role="tabpanel" aria-labelledby="costing-tab-product-prices" hidden={tab !== 'product-prices'}>
        <ProductPrices />
      </div>
    </div>
  );
}
