import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateInput } from '../../../components/DateInput';
import { api } from '@erp/lib/api';
import { inventoryError } from '@erp/lib/rawInventoryApi';
import { finishedGoodName, type FinishedGood } from '@erp/lib/finishedGoodsData';
import { useSharedEntry, useSharedEntryAccess, useConfirmSharedSave } from '@erp/context/SharedEntriesContext';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';

type Settings = { averageWeight: number | string; unitPrice: number | string; vatApplicable: boolean; ledApplicable: boolean; marginPercent: number | string };
type Row = { productId: string; settings: Partial<Settings>; quantity: string | null; averageWeight: string | null; totalKG: string | null; unitPrice: string | null; pricePerKG: string | null; withoutVAT: string | null; led: string | null; margin: string | null; cop: string | null; totalCOP: string | null; missing: string[] };
type Report = { date: string; currency: string; usdRate?: { rate: number; date: string }; rows: Row[] };
const columns = ['Customer', 'Item details', 'Category', 'Size', 'Brand', 'Packing size', 'Stock quantity', 'Unit', 'Average weight (kg)', 'Total kg', 'Price / unit (UGX)', 'Price / kg (UGX)', 'Without VAT', 'LED', 'Margin', 'COP / unit', 'Total COP', 'Details'];
const values = ['quantity','averageWeight','totalKG','unitPrice','pricePerKG','withoutVAT','led','margin','cop','totalCOP'] as const;
const fmt = (value: string | number | null | undefined) => value == null ? '—' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export function FinishedGoodsCOPTable({ products, categories, revision }: { products: FinishedGood[]; categories: Record<string,string>; revision: unknown }) {
  const [settings, setSettings] = useSharedEntry<Record<string,Settings>>('finished-cop-settings', {});
  const access = useSharedEntryAccess('finished-cop-settings'), confirm = useConfirmSharedSave();
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [report, setReport] = useState<Report>(), [error, setError] = useState(''), [busy, setBusy] = useState(false), [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState<string>(), [draft, setDraft] = useState<Settings>({ averageWeight:'', unitPrice:'', vatApplicable:true, ledApplicable:false, marginPercent:'' });
  const [saveError, setSaveError] = useState(''), [saving, setSaving] = useState(false), [limit, setLimit] = useState(25);
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError(''); setReport(undefined);
    void api.get<Report>('/finished-stock/cop/', { params: { date }, signal: controller.signal }).then(({data}) => { if (!controller.signal.aborted) setReport(data); }).catch(cause => { if (!controller.signal.aborted) setError(inventoryError(cause)); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [date, refresh, revision]);
  const byId = new Map(report?.rows.map(row => [row.productId,row]));
  const selected = products.map(product => ({ product, row: byId.get(product.id) })).sort((a,b) => {
    const categoryOrder:Record<string,number>={'flat-bags':0,'carrier-bags':1,packing:2};
    const category=(categoryOrder[a.product.category]??3)-(categoryOrder[b.product.category]??3);
    return category || a.product.subgroup.localeCompare(b.product.subgroup) || a.product.sourceRow-b.product.sourceRow;
  });
  const incomplete = selected.filter(({row}) => !row || row.totalCOP === null).length;
  const total = selected.reduce((sum,{row}) => sum + Number(row?.totalCOP ?? 0),0);
  const exportCsv = () => {
    const rows: (string|number|null)[][] = [columns.slice(0,-1), ...selected.map(({product:p,row:r}) => [p.customer,finishedGoodName(p),categories[p.category]??p.category,p.size,p.brand,p.packingSize,r?.quantity??null,p.unit,...values.slice(1).map(key => r?.[key]??null)])];
    const escape = (value: string|number|null) => { const text = value == null ? '' : String(value); return '"' + (/^[=+@-]/.test(text) && typeof value==='string' ? "'" : '') + text.replace(/"/g,'""') + '"'; };
    const url = URL.createObjectURL(new Blob([rows.map(row=>row.map(escape).join(',')).join('\n')], {type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a'); link.href=url; link.download=`finished-goods-cop-${date}.csv`; link.click(); URL.revokeObjectURL(url);
  };
  return <section className="space-y-4" aria-label="Finished goods COP">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold text-navy">Finished goods · COP</h2><p className="text-sm text-gray-600">Prices and COP in UGX. Quantity is stock on hand on the report date.</p></div><div className="flex flex-wrap items-end gap-3"><label>Report date<DateInput required value={date} onValueChange={setDate} className={ENTRY_INPUT}/></label><button className="rounded border px-3 py-2" disabled={busy||saving} onClick={()=>setRefresh(n=>n+1)}>Refresh</button><button className="rounded border px-3 py-2" disabled={!report||busy} onClick={exportCsv}>Export CSV</button></div></div>
    <div className="flex flex-wrap justify-between gap-3 rounded-card border bg-white p-4"><div><p className="text-sm">USD rate: {report?.usdRate ? `1 USD = ${fmt(report.usdRate.rate)} UGX · ${report.usdRate.date}` : 'Not saved for this date'}</p><Link to="/masters?section=exchange-rates" className="text-sm underline">Open USD rate in Masters</Link></div><div className="text-right"><p className="text-sm text-gray-500">{incomplete ? 'Recorded total COP (incomplete)' : 'Total COP'}</p><p className="text-2xl font-semibold text-navy">{report ? `UGX ${fmt(total)}` : '—'}</p><p className="text-xs">{products.length} variants · {incomplete} need details</p></div></div>
    <p className="text-xs text-gray-600">Total kg = quantity × average weight. Without VAT = price ÷ 1.18 when VAT is selected. LED = higher of 2.5% of that price or USD 70/tonne × unit weight × saved USD rate. COP = without VAT − LED − margin; total COP = COP × quantity. Kg items use 1 kg per unit. This report does not post accounting entries.</p>
    {busy && <p role="status">Calculating finished-goods COP…</p>}{error && <p role="alert" className="text-red-700">{error}</p>}
    {editing && <form className="space-y-3 rounded-card border bg-white p-4" onSubmit={async e=>{e.preventDefault();setSaving(true);setSaveError('');try{setSettings(current=>({...current,[editing]:draft}));await confirm();setEditing(undefined);setRefresh(n=>n+1);}catch(cause){setSaveError(inventoryError(cause));}finally{setSaving(false);}}}>
      <h3 className="font-semibold">COP details · {products.find(p=>p.id===editing) ? finishedGoodName(products.find(p=>p.id===editing)!) : editing}</h3><fieldset disabled={saving} className="flex flex-wrap items-end gap-3">{(['averageWeight','unitPrice','marginPercent'] as const).map((key,i)=><label key={key}>{['Average unit weight (kg)','Selling price / unit (UGX)','Margin (%)'][i]}<input className={ENTRY_INPUT} required type="number" min={key==='averageWeight'?'0.000001':'0'} max={key==='marginPercent'?100:undefined} step="any" readOnly={key==='averageWeight'&&products.find(p=>p.id===editing)?.unit.toLowerCase()==='kg'} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></label>)}<label><input type="checkbox" checked={draft.vatApplicable} onChange={e=>setDraft({...draft,vatApplicable:e.target.checked})}/> Price includes VAT (18%)</label><label><input type="checkbox" checked={draft.ledApplicable} onChange={e=>setDraft({...draft,ledApplicable:e.target.checked})}/> Apply LED</label><button className="rounded border px-3 py-2">{saving?'Saving…':'Save details'}</button><button type="button" onClick={()=>setEditing(undefined)}>Cancel</button></fieldset>{saveError&&<p role="alert" className="text-red-700">{saveError}</p>}
    </form>}
    {report && <div className="overflow-x-auto rounded-card border bg-white"><table className="w-full min-w-[2300px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-600"><tr>{columns.map(column=><th scope="col" key={column} className="px-3 py-3">{column}</th>)}</tr></thead><tbody className="divide-y">{selected.slice(0,limit).map(({product:p,row:r})=><tr key={p.id} className="hover:bg-gray-50"><td className="px-3 py-3">{p.customer||'—'}</td><td className="px-3 py-3 font-medium">{finishedGoodName(p)}<p className="text-xs font-normal text-gray-500">{p.subgroup}</p></td><td className="px-3 py-3">{categories[p.category]??p.category}</td><td className="px-3 py-3">{p.size||'—'}</td><td className="px-3 py-3">{p.brand||'—'}</td><td className="px-3 py-3">{p.packingSize||'—'}</td><td className="px-3 py-3 text-right tabular-nums">{fmt(r?.quantity)}</td><td className="px-3 py-3">{p.unit}</td>{values.slice(1).map(key=><td key={key} className={`px-3 py-3 text-right tabular-nums ${key==='totalCOP'?'font-semibold text-navy':''}`}>{fmt(r?.[key])}</td>)}<td className="px-3 py-3 min-w-48">{r?.missing.length ? <p className="text-xs text-amber-800">Missing: {r.missing.join(', ')}</p> : <p className="text-xs text-gray-500">Margin {r?.settings.marginPercent}% · VAT {r?.settings.vatApplicable?'Yes':'No'} · LED {r?.settings.ledApplicable?'Yes':'No'}</p>}{access.writable&&<button className="mt-1 underline" disabled={saving} onClick={()=>{setSaveError('');setEditing(p.id);const existing=settings[p.id]??r?.settings;setDraft({averageWeight:p.unit.toLowerCase()==='kg'?1:existing?.averageWeight??'',unitPrice:existing?.unitPrice??'',vatApplicable:existing?.vatApplicable??true,ledApplicable:existing?.ledApplicable??false,marginPercent:existing?.marginPercent??''});}}>Edit details</button>}</td></tr>)}{!products.length&&<tr><td colSpan={columns.length} className="p-8 text-center">No finished goods match your filters.</td></tr>}</tbody><tfoot className="border-t bg-gray-50"><tr><th colSpan={16} className="px-3 py-3 text-right">{incomplete?'Recorded total COP (incomplete)':'Total COP'}</th><td className="px-3 py-3 text-right font-semibold">{fmt(total)}</td><td/></tr></tfoot></table><div className="flex justify-between border-t p-3 text-sm"><span>Showing {Math.min(limit,products.length)} of {products.length}</span>{limit<products.length&&<button onClick={()=>setLimit(n=>n+25)}>Show more</button>}</div></div>}
  </section>;
}
