import { useState } from 'react';
import { MIXING_RECIPES } from '@erp/lib/mixingRecipes';
import type { ProductMix } from '@erp/lib/productPricing';
import { useSharedEntry, useSharedEntryAccess, useConfirmSharedSave } from '@erp/context/SharedEntriesContext';

const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
function productParts(name: string) {
  const [product, colour = ''] = name.split(' · ');
  return { product, colour };
}
function exists(mix: ProductMix, product: string, colour: string) {
  const name = normalize(mix.product);
  return name === normalize(product) && (!colour || !mix.colour || normalize(mix.colour) === normalize(colour));
}
function matches(mix: ProductMix, recipe: (typeof MIXING_RECIPES)[number]) {
  const { product, colour } = productParts(recipe.name);
  return mix.id === recipe.id || (recipe.id === 'mixings-2-5' && exists(mix, product, colour));
}
export function WorkbookMixingImport() {
  const [mixes, setMixes] = useSharedEntry<ProductMix[]>('costing-mixing', []);
  const access = useSharedEntryAccess('costing-mixing');
  const confirm = useConfirmSharedSave();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const missing = MIXING_RECIPES.filter(recipe => {
    return !mixes.some(mix => matches(mix, recipe));
  });
  async function importMissing() {
    setBusy(true); setMessage('');
    try {
      setMixes(current => {
        const next = [...current];
        for (const recipe of MIXING_RECIPES) {
          const { product, colour } = productParts(recipe.name);
          if (next.some(mix => matches(mix, recipe))) continue;
          next.push({ id: recipe.id, product, colour, lines: recipe.materials.map((material, index) => ({
            id: `${recipe.id}-line-${index + 1}`, item: material.name, kg: material.kg, actualKg: material.actualMixing ?? null
          })) });
        }
        return next;
      });
      await confirm();
      setMessage('Workbook mixings saved. Existing products were preserved. Select production levels when needed.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save workbook mixings.'); }
    finally { setBusy(false); }
  }
  return <div className="rounded-card border border-gray-200 bg-white p-4">
    <h3 className="font-semibold text-navy">Workbook product mixings</h3>
    <p className="mt-1 text-sm text-gray-600">{missing.length} of {MIXING_RECIPES.length} workbook mixings are available to import. Existing products are kept.</p>
    <button type="button" disabled={!access.writable || busy || !missing.length} onClick={() => void importMissing()} className="mt-3 rounded-card bg-navy px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? 'Saving…' : 'Import missing workbook mixings'}</button>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
  </div>;
}
