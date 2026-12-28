import { TableSearch } from '@erp/components/ui/TableSearch';
import { matchesTableSearch } from '@erp/lib/tableSearch';
import { EditFinishedGoodModal } from './EditFinishedGoodModal';
import { useInventory } from '@erp/context/InventoryContext';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateInput } from '../../../components/DateInput';
import { api } from '@erp/lib/api';
import { inventoryError } from '@erp/lib/rawInventoryApi';
import { finishedGoodName, type FinishedGood } from '@erp/lib/finishedGoodsData';
import { useSharedEntryAccess } from '@erp/context/SharedEntriesContext';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';

type Settings = { averageWeight: number | string; unitPrice: number | string; vatApplicable: boolean; ledApplicable: boolean; marginPercent: number | string };
type Row = { productId: string; settings: Partial<Settings>; quantity: string | null; averageWeight: string | null; totalKG: string | null; unitPrice: string | null; pricePerKG: string | null; withoutVAT: string | null; led: string | null; margin: string | null; cop: string | null; totalCOP: string | null; missing: string[] };
type Report = { date: string; currency: string; usdRate?: { rate: number; date: string }; rows: Row[] };
const columns = ['Customer', 'Item details', 'Category', 'Size', 'Brand', 'Packing size', 'Opening stock (O/S)', 'Stock quantity', 'Available now', 'Unit', 'Average weight (kg)', 'Total kg', 'Price / unit (UGX)', 'Price / kg (UGX)', 'Without VAT', 'LED', 'Margin', 'COP / unit', 'Total COP', 'Details'];
const values = ['quantity','averageWeight','totalKG','unitPrice','pricePerKG','withoutVAT','led','margin','cop','totalCOP'] as const;
const stockStatus = (value: number | null | undefined) => value == null ? 'Not recorded'
  : value < 0 ? 'Negative balance' : value === 0 ? 'Out of stock' : 'In stock';
const fmt = (value: string | number | null | undefined) => value == null ? '—' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export function FinishedGoodsCOPTable({ products, categories, revision, available, onHistory }: { products: FinishedGood[]; categories: Record<string,string>; revision: unknown; available: Map<string, number | null>; onHistory: (id: string) => void }) {
  const access = useSharedEntryAccess('finished-cop-settings');
  const { reloadFinished } = useInventory();
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [report, setReport] = useState<Report>(), [error, setError] = useState(''), [busy, setBusy] = useState(false), [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState<string>(), [limit, setLimit] = useState(25);
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError(''); setReport(undefined);
    void api.get<Report>('/finished-stock/cop/', { params: { date }, signal: controller.signal }).then(({data}) => { if (!controller.signal.aborted) setReport(data); }).catch(cause => { if (!controller.signal.aborted) setError(inventoryError(cause)); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [date, refresh, revision]);
  const [query, setQuery] = useState('');
  const [column, setColumn] = useState('');
  const byId = new Map(report?.rows.map(row => [row.productId,row]));
  const selected = products.map(product => ({ product, row: byId.get(product.id) })).filter(({ product, row }) => {
    const fields: Record<string, unknown[]> = {
      Category: [categories[product.category] ?? product.category],
      Brand: [product.brand],
      Unit: [product.unit],
      Product: [finishedGoodName(product), product.subgroup],
    };
    return matchesTableSearch(query, fields[column] ?? [
    product.id, finishedGoodName(product), product.subgroup, product.customer, product.size, product.brand, product.packingSize,
    categories[product.category] ?? product.category, product.openingDate, formatDisplayDate(product.openingDate), product.unit,
    fmt(product.openingStock), fmt(available.get(product.id)), stockStatus(available.get(product.id)), ...values.flatMap(key => [row?.[key], fmt(row?.[key])]), row?.missing,
    row?.settings.marginPercent, `VAT ${row?.settings.vatApplicable ? 'Yes' : 'No'}`, `LED ${row?.settings.ledApplicable ? 'Yes' : 'No'}`,
    ]);
  }).sort((a,b) => {
    const categoryOrder:Record<string,number>={'flat-bags':0,'carrier-bags':1,packing:2};
    const category=(categoryOrder[a.product.category]??3)-(categoryOrder[b.product.category]??3);
    return category || a.product.sourceRow-b.product.sourceRow;
  });
  const incomplete = selected.filter(({row}) => !row || row.totalCOP === null || row.missing.length > 0).length;
  const total = selected.reduce((sum,{row}) => sum + Number(row?.totalCOP ?? 0),0);
  return <section className="space-y-4" aria-label="Finished goods COP">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold text-navy">Finished goods · COP</h2><p className="text-sm text-gray-600">Prices and COP in UGX. Opening stock (O/S) shows the recorded starting balance and date. Stock quantity is the balance on the costing date. Available now excludes reservations.</p></div><div className="flex flex-wrap items-end gap-3"><label>Costing date<DateInput required value={date} onValueChange={setDate} className={ENTRY_INPUT}/></label><button className="rounded border px-3 py-2" disabled={busy||!!editing} onClick={()=>setRefresh(n=>n+1)}>Refresh</button></div></div>
    <div className="flex flex-wrap justify-between gap-3 rounded-card border bg-white p-4"><div><p className="text-sm">USD rate: {report?.usdRate ? `1 USD = ${fmt(report.usdRate.rate)} UGX · ${formatDisplayDate(report.usdRate.date)}` : 'Not saved for this date'}</p><Link to="/masters?section=exchange-rates" className="text-sm underline">Open USD rate in Masters</Link></div><div className="text-right"><p className="text-sm text-gray-500">{incomplete ? 'Recorded total COP (incomplete)' : 'Total COP'}</p><p className="text-2xl font-semibold text-navy">{report ? `UGX ${fmt(total)}` : '—'}</p><p className="text-xs">{selected.length} variants · {incomplete} need details</p></div></div>
    <p className="text-xs text-gray-600">Total kg = quantity × average weight. Without VAT = price ÷ 1.18 when VAT is selected. LED = higher of 2.5% of that price or USD 70/tonne × unit weight × saved USD rate. COP = without VAT − LED − margin; total COP = COP × quantity. Kg items use 1 kg per unit. This report does not post accounting entries.</p>
    <TableSearch label="Search finished goods" columns={['Category', 'Brand', 'Unit', 'Product']} onColumnChange={value => { setColumn(value); setLimit(25); }} onSearch={value => { setQuery(value); setLimit(25); }} />
    {busy && <p role="status">Calculating finished-goods COP…</p>}{error && <p role="alert" className="text-red-700">{error}</p>}
    {editing && <EditFinishedGoodModal id={editing} categories={categories} calculated={byId.get(editing)} onClose={()=>setEditing(undefined)} onSaved={()=>{setEditing(undefined);setRefresh(n=>n+1);void reloadFinished();}} />}
    <div tabIndex={0} role="region" aria-label="Scrollable finished goods costing table" className="overflow-x-auto rounded-card border bg-white"><table data-custom-search className="w-full min-w-[2400px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-600"><tr>{columns.map(column=><th scope="col" key={column} className="px-3 py-3">{column}</th>)}</tr></thead><tbody className="divide-y">{selected.slice(0,limit).map(({product:p,row:r})=><tr key={p.id} className="hover:bg-gray-50"><td className="px-3 py-3">{p.customer||'—'}</td><td className="px-3 py-3 font-medium">{finishedGoodName(p)}<p className="text-xs font-normal text-gray-500">{p.subgroup}</p></td><td className="px-3 py-3">{categories[p.category]??p.category}</td><td className="px-3 py-3">{p.size||'—'}</td><td className="px-3 py-3">{p.brand||'—'}</td><td className="px-3 py-3">{p.packingSize||'—'}</td><td className="px-3 py-3 text-right tabular-nums"><span>{fmt(p.openingStock)}</span><p className="mt-1 whitespace-nowrap text-xs text-gray-500">O/S on {formatDisplayDate(p.openingDate)}</p></td><td className="px-3 py-3 text-right tabular-nums">{fmt(r?.quantity)}</td><td className="px-3 py-3 text-right tabular-nums"><p>{fmt(available.get(p.id))}</p><p className="text-xs text-gray-500">{stockStatus(available.get(p.id))}</p></td><td className="px-3 py-3">{p.unit}</td>{values.slice(1).map(key=><td key={key} className={`px-3 py-3 text-right tabular-nums ${key==='totalCOP'?'font-semibold text-navy':''}`}>{fmt(r?.[key])}</td>)}<td className="px-3 py-3 min-w-48">{r?.missing.length ? <p className="text-xs text-amber-800">Missing: {r.missing.join(', ')}</p>  : r && <p className="text-xs text-gray-500">Margin {r.settings.marginPercent}% · VAT {r?.settings.vatApplicable?'Yes':'No'} · LED {r?.settings.ledApplicable?'Yes':'No'}</p>}<button type="button" className="mr-3 mt-1 underline" aria-label={`Movement history for ${finishedGoodName(p)}`} onClick={()=>onHistory(p.id)}>Movement history</button>{access.writable&&<button className="mt-1 underline" onClick={()=>setEditing(p.id)}>Edit details</button>}</td></tr>)}{!selected.length&&<tr><td colSpan={columns.length} className="p-8 text-center">No finished goods match your filters.</td></tr>}</tbody><tfoot className="border-t bg-gray-50"><tr><th colSpan={18} className="px-3 py-3 text-right">{incomplete?'Recorded total COP (incomplete)':'Total COP'}</th><td className="px-3 py-3 text-right font-semibold">{report ? fmt(total) : fmt(null)}</td><td/></tr></tfoot></table><div className="flex justify-between border-t p-3 text-sm"><span>Showing {Math.min(limit,selected.length)} of {selected.length}</span>{limit<selected.length&&<button onClick={()=>setLimit(n=>n+25)}>Show more</button>}</div></div>
  </section>;
}
