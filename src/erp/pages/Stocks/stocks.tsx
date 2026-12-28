import { movementsByProduct, stockReportDays } from '@erp/lib/finishedStockReport';
import { finishedReceiptDefaults, type SavedReceiptSettings } from '@erp/lib/finishedReceiptDefaults';
import { FinishedGoodsCOPTable } from './FinishedGoodsCOPTable';
import { formatDisplayDate } from '../../lib/formatDisplayDate';
import { DateInput } from '../../../components/DateInput';
import { useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import { StockIntelligence } from '@erp/components/StockIntelligence';
import { api } from '@erp/lib/api';
import { inventoryError } from '@erp/lib/rawInventoryApi';
import { useAuth } from '@erp/context/AuthContext';
import { FinishedGoodsHistory } from './FinishedGoodsHistory';
import { Link, useSearchParams } from 'react-router-dom';
import { reserved } from '@erp/lib/fulfillment';
import { useMemo, useState } from 'react';
import { ArrowDownToLine } from 'lucide-react';
import { Card } from '@erp/components/ui/Card';
import { ConfirmationDialog } from '@erp/components/ui/ConfirmationDialog';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { InventoryMovementModal } from '@erp/components/ui/InventoryMovementModal';
import { useInventory } from '@erp/context/InventoryContext';
import { FINISHED_BY_ID, FINISHED_CATEGORY_LABEL, finishedBalance, finishedGoodName, finishedGoodLabel, type FinishedCategory, type FinishedGoodsMovement } from '@erp/lib/finishedGoodsData';

type CategoryFilter = FinishedCategory | 'all';

const fmt = (value: number | null) => value === null ? 'Not recorded' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const BUTTON = 'flex items-center gap-2 rounded-card border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-navy';

export function StockPage() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const stockAccess=useSharedEntryAccess('inventory-ledger');
  const stockSaveBlocked=user?.id.startsWith('demo-')?'Sign in with a real backend account to record Stock IN.':stockAccess.error?`Stock IN is unavailable: ${stockAccess.error}`:!stockAccess.loaded?'Loading shared stock records. Stock IN will be available after loading finishes.':!stockAccess.writable?'Your backend account does not have permission to save the stock ledger.':'';
  const { ledger, finishedMovements, addFinishedMovement, finishedPieces, updateFinishedPieces, finishedProducts: FINISHED_GOODS, finishedLoading, finishedError, reloadFinished, finishedCategories, canAddFinishedCategory } = useInventory();
  const cartonReceipts = useMemo(() => {
    const latest = new Map<string, FinishedGoodsMovement>();
    for (const movement of finishedMovements) {
      if (movement.type !== 'IN' || !movement.receiptPricing) continue;
      const previous = latest.get(movement.productId);
      if (!previous || movement.date >= previous.date) latest.set(movement.productId, movement);
    }
    return latest;
  }, [finishedMovements]);

  const CATEGORIES = Object.entries(finishedCategories);
  const [newCategory, setNewCategory] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState('');
  const [category, setCategory] = useState<CategoryFilter>(() => params.get('category') ?? 'all');
  const [confirmCategoryDelete, setConfirmCategoryDelete] = useState(false);
  const [brand, setBrand] = useState(() => params.get('brand') ?? 'all');
  const [unit, setUnit] = useState(() => params.get('unit') ?? 'all');
  const [from, setFrom] = useState(() => params.get('from') ?? '');
  const [to, setTo] = useState(() => params.get('to') ?? '');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [direction, setDirection] = useState<'IN' | null>(null);
  const [receiptSettings, setReceiptSettings] = useState<Record<string,SavedReceiptSettings>>({});
  const [receiptInputsLoading, setReceiptInputsLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const indexed = useMemo(() => movementsByProduct(finishedMovements), [finishedMovements]);
  const balances = useMemo(() => new Map(FINISHED_GOODS.map(product => [product.id, finishedBalance(product, indexed.get(product.id) ?? [])])), [FINISHED_GOODS, indexed]);
  const inCategory = FINISHED_GOODS.filter(product => category === 'all' || product.category === category);
  const brands = [...new Map(inCategory.filter(product => product.brand).map(product => [product.brand.toLowerCase(), product.brand])).values()].sort((a, b) => a.localeCompare(b));
  const units = [...new Set(inCategory.map(product => product.unit))].sort();
  const products = inCategory.filter(product => (brand === 'all' || product.brand.toLowerCase() === brand.toLowerCase())
    && (unit === 'all' || product.unit === unit));
  const available = new Map(products.map(product => {
    const physical = balances.get(product.id)?.currentStock ?? null;
    return [product.id, physical === null ? null : physical - reserved(ledger, product.id)];
  }));
  const dailyParams = new URLSearchParams({ from, to, ...(category !== 'all' && { category }),
    ...(brand !== 'all' && { brand }), ...(unit !== 'all' && { unit }) });
  const historyProduct = products.find(product => product.id === expanded);
  if (finishedLoading) return <p role="status" className="p-6">Loading finished-goods stock…</p>;
  if (finishedError) return <Card><p role="alert" className="text-red-700">{finishedError}</p><button className="mt-3 underline" onClick={() => void reloadFinished()}>Reload stock</button></Card>;
  return <div className="space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
      <div><h1 className="text-2xl font-semibold text-navy">Finished Goods</h1></div>
      <div className="flex items-center gap-2 flex-wrap max-w-full">{user?.role === "admin" ? <button type="button" disabled={!!stockSaveBlocked||receiptInputsLoading} onClick={async () => { setReceiptInputsLoading(true); setNotice(''); try { const [{data}] = await Promise.all([api.get<{rows:{productId:string;settings:SavedReceiptSettings}[]}>('/finished-stock/cop/'), reloadFinished()]); setReceiptSettings(Object.fromEntries(data.rows.map(row=>[row.productId,row.settings]))); setDirection('IN'); } catch(cause) { setNotice(inventoryError(cause)); } finally { setReceiptInputsLoading(false); } }} className={BUTTON+' disabled:opacity-50'}><ArrowDownToLine size={16} />Stock IN</button> : <Link to="/job-cards" className={BUTTON}><ArrowDownToLine size={16} />Receive Approved Batch</Link>}</div>
    </header>
    {stockSaveBlocked&&<Card><p role={stockAccess.error?'alert':'status'}>{stockSaveBlocked}</p>{stockAccess.error&&stockAccess.retry&&<button type="button" className="mt-2 underline" onClick={stockAccess.retry}>Retry loading stock records</button>}</Card>}
    {notice && <p role="status" className="rounded-card bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</p>}
    <details className="rounded-card border bg-white p-4"><summary className="cursor-pointer font-semibold text-navy">Stock alerts, product conversions & costing summary</summary><StockIntelligence/></details>
    <div className="flex flex-wrap items-end gap-3 print:hidden">
    {canAddFinishedCategory && (addingCategory ? (
      <form className="flex flex-wrap items-end gap-3 print:hidden" onSubmit={async event => {
        event.preventDefault();
        if (savingCategory || !newCategory.trim()) return;
        setSavingCategory(true);
        setCategoryError('');
        try {
          await api.post('/finished-stock/', { name: newCategory });
          setAddingCategory(false);
          setNewCategory('');
          await reloadFinished();
        } catch (error) {
          setCategoryError(inventoryError(error));
        } finally {
          setSavingCategory(false);
        }
      }}>
        <label className="text-sm">Category name<input className={ENTRY_INPUT} autoFocus required maxLength={80} value={newCategory} onChange={event => setNewCategory(event.target.value)} /></label>
        <button className={BUTTON} disabled={savingCategory}>Save category</button>
        <button className={BUTTON} type="button" disabled={savingCategory} onClick={() => { setAddingCategory(false); setCategoryError(''); }}>Cancel</button>
        {categoryError && <p role="alert" className="text-sm text-red-700">{categoryError}</p>}
      </form>
    ) : <button type="button" className={BUTTON + ' print:hidden'} onClick={() => setAddingCategory(true)}>Add category</button>)}
      <label className="text-sm font-medium text-gray-700">
        Category
        <select className={ENTRY_INPUT} value={category} onChange={event => {
          setCategory(event.target.value);
          setBrand('all');
          setUnit('all');
          setExpanded(null);
        }}>
          <option value="all">All categories</option>
          {CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {user?.role === 'admin' && category !== 'all' && finishedCategories[category] && !Object.prototype.hasOwnProperty.call(FINISHED_CATEGORY_LABEL, category) && (
        <button type="button" className={BUTTON} onClick={() => { setCategoryError(''); setConfirmCategoryDelete(true); }}>Delete category</button>
      )}
      {confirmCategoryDelete && <ConfirmationDialog
        title="Delete category?"
        closeLabel="Cancel"
        onClose={() => setConfirmCategoryDelete(false)}
        confirm={{ label: savingCategory ? 'Deleting…' : 'Delete category', action: async () => {
          if (savingCategory) return;
          setSavingCategory(true);
          setCategoryError('');
          try {
            await api.delete('/finished-stock/', { params: { category } });
            setConfirmCategoryDelete(false);
            setCategory('all');
            setBrand('all');
            setUnit('all');
            setExpanded(null);
            await reloadFinished();
          } catch (error) {
            setCategoryError(inventoryError(error));
          } finally {
            setSavingCategory(false);
          }
        } }}
      >
        <p>Delete <strong>{finishedCategories[category]}</strong> from Finished Goods?</p>
        {categoryError && <p role="alert" className="text-red-700">{categoryError}</p>}
      </ConfirmationDialog>}
    </div>
    <div className="flex flex-wrap items-end gap-3 print:hidden">
      <select aria-label="Brand" value={brand} onChange={event => { setBrand(event.target.value); setExpanded(null); }} className={`${ENTRY_INPUT} !w-auto max-w-[220px]`}><option value="all">All brands</option>{brands.map(value => <option key={value}>{value}</option>)}</select>
      <select aria-label="Unit" value={unit} onChange={event => { setUnit(event.target.value); setExpanded(null); }} className={`${ENTRY_INPUT} !w-auto`}><option value="all">All units</option>{units.map(value => <option key={value}>{value}</option>)}</select>
    </div>
    <section aria-label="Stock movement report" className="flex flex-wrap items-end gap-3 print:hidden">
      <label>From<DateInput aria-label="Daily report start date" value={from} onValueChange={setFrom} className={ENTRY_INPUT} /></label>
      <label>To<DateInput aria-label="Daily report end date" value={to} onValueChange={setTo} className={ENTRY_INPUT} /></label>
      {stockReportDays(from, to).length
        ? <Link className={BUTTON} to={`/stock/daily-movements?${dailyParams}`}>View daily movements</Link>
        : <button className={BUTTON} type="button" disabled>View daily movements</button>}
      {from && to && !stockReportDays(from, to).length && <p role="alert">Choose a valid date range of up to 366 days.</p>}
    </section>
    <FinishedGoodsCOPTable products={products} categories={finishedCategories} revision={finishedMovements}
      available={available} onHistory={setExpanded} />
    {historyProduct && <FinishedGoodsHistory key={historyProduct.id} product={historyProduct}
      movements={indexed.get(historyProduct.id) ?? []} available={available.get(historyProduct.id) ?? null}
      latestPricing={cartonReceipts.get(historyProduct.id)?.receiptPricing} onClose={() => setExpanded(null)} />}
    {direction && <InventoryMovementModal finishedGoods saveBlockedReason={stockSaveBlocked} direction={direction} title="Finished Goods" categories={CATEGORIES} initialCategory={category === 'all' ? 'carrier-bags' : category}
      options={FINISHED_GOODS.map(product => ({ id: product.id, name: finishedGoodLabel(product), category: product.category, unit: product.unit, openingDate: product.openingDate, available: balances.get(product.id)!.currentStock === null ? null : balances.get(product.id)!.currentStock! - reserved(ledger, product.id),
        pieces: finishedPieces[product.id] ?? product.pieces, customer: product.customer, receiptDefaults: finishedReceiptDefaults(product.unit, receiptSettings[product.id], cartonReceipts.get(product.id)?.receiptPricing),
        fields: [['Item details', finishedGoodName(product)], ['Stock group', product.subgroup || '—'], ['Category', finishedCategories[product.category] ?? product.category], ['Unit', product.unit], ['O/S on', formatDisplayDate(product.openingDate)], ['Size', product.size || '—'], ['Brand', product.brand || '—'], ['Packaging', product.packingSize || '—'], ['Customer', product.customer || '—'], ['Opening Stock', fmt(balances.get(product.id)!.openingStock)], ['Stock IN', fmt(balances.get(product.id)!.stockIn)], ['Stock OUT', fmt(balances.get(product.id)!.stockOut)], ['Status', balances.get(product.id)!.currentStock === null ? 'Not recorded' : balances.get(product.id)!.currentStock! < 0 ? 'Negative balance' : balances.get(product.id)!.currentStock === 0 ? 'Out of stock' : 'In Stock']],
        detail: `${finishedCategories[product.category] ?? product.category} · ${product.subgroup} · Source row ${product.sourceRow}` }))}
      onClose={() => setDirection(null)} onSave={entry => {
        if(stockSaveBlocked)throw new Error(stockSaveBlocked);
        const product = FINISHED_BY_ID.get(entry.materialId)!;
        addFinishedMovement({ requestId: entry.requestId, productId: product.id, date: entry.date, type: direction, quantity: entry.quantity, unit: product.unit, reference: entry.reference, remarks: entry.remarks, movementPurpose: 'receipt', customer: entry.customer, ...(entry.receiptPricing ? { receiptPricing: entry.receiptPricing } : {}) });
        if (direction === 'IN' && entry.pieces !== undefined) updateFinishedPieces(product.id, entry.pieces);
        setNotice(`Stock ${direction} recorded: ${fmt(entry.quantity)} ${product.unit} · ${finishedGoodLabel(product)}.`);
      }} />}
  </div>;
}
