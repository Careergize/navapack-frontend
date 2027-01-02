import { NumberInput } from '@erp/components/ui/NumberInput';
import { formatDisplayDate } from '../lib/formatDisplayDate';
import { DateInput } from '../../components/DateInput';
import { useSharedEntry } from '@erp/context/SharedEntriesContext';
import { masterExchangeRate } from '@erp/lib/exchangeRates';
import type { ExchangeRate } from '@erp/types';
import { RawMaterialQuickCreate } from '@erp/components/ui/RawMaterialQuickCreate';
import { CurrencySelect } from '@erp/components/ui/CurrencySelect';
import { SupplierPicker } from '@erp/components/ui/SupplierPicker';
import { exportPurchaseOrderPdf } from './exportPurchaseOrderPdf';
import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@erp/lib/api';
import { useAuth } from '@erp/context/AuthContext';
import { Card } from '@erp/components/ui/Card';
import { useInventory } from '@erp/context/InventoryContext';
import { SearchSelect } from '@erp/components/ui/SearchSelect';
import { finishedBalance, finishedGoodLabel, type FinishedCategory } from '@erp/lib/finishedGoodsData';

interface NewItem { category: FinishedCategory; subgroup: string; customer: string; size: string; brand: string; packing_size: string }
export interface Line { id?: number; description: string; unit: string; quantity: string; unit_price: string; stock_mode: 'existing' | 'manual' | 'raw'; stock_item: string | null; raw_material?: string | null; new_item?: NewItem; stock_posted?: boolean; quantity_received?: string; quantity_remaining?: string; stock_label?: string }
interface Draft {
  request_id: string; supplier_name: string; supplier_reference: string; supplier_contact: string;
  supplier_address: string; order_date: string; delivery_date: string; delivery_address: string;
  currency: string; payment_terms: string; notes: string; lines: Line[]; receipt_method: 'immediate' | 'grn';
}
export interface Order extends Draft { id: number; number: string; total: string; total_ugx?: string | null; status: string; can_receive: boolean }
const input = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-navy';
const button = 'rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-50';
const emptyLine = (): Line => ({ description: '', unit: '', quantity: '', unit_price: '', stock_mode: 'existing', stock_item: null });
const newItem = (): NewItem => ({ category: 'carrier-bags', subgroup: '', customer: '', size: '', brand: '', packing_size: '' });
const today = () => new Date().toLocaleDateString('en-CA');
function newDraft(): Draft {
  return { request_id: crypto.randomUUID(), supplier_name: '', supplier_reference: '', supplier_contact: '', supplier_address: '', order_date: today(), delivery_date: '', delivery_address: '', currency: 'UGX', payment_terms: '', notes: '', lines: [emptyLine()], receipt_method: 'grn' };
}
function message(error: unknown): string {
  const data = (error as { response?: { data?: unknown } }).response?.data;
  if (!data) return 'Unable to reach the purchase order server. Check your connection and retry.';
  function flatten(value: unknown): string {
    if (Array.isArray(value)) return value.map(flatten).join(' ');
    if (value && typeof value === 'object') return Object.entries(value).map(([key, item]) => `${key}: ${flatten(item)}`).join(' ');
    return String(value);
  }
  return flatten(data);
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1 text-sm font-medium text-slate-600"><span>{label}</span>{children}</label>;
}

export function PurchaseOrders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [sharedOrders,setSharedOrders]=useState<{id:number;number:string;date:string;requiredDate:string;customer:string;item:string;quantity:string;unit:string;unitPrice:string;discount:string;currency:string}[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [canCreate, setCanCreate] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const query = '';
  const demo = user?.id.startsWith('demo-');
  async function load(more = false) {
    setLoading(true); setError('');
    try {
      const { data } = await api.get<{ results: Order[]; next: string | null; can_create: boolean }>(more && next ? next : '/purchase-orders/', { timeout: 15000 });
      setOrders(previous => more ? [...previous, ...data.results] : data.results);
      setNext(data.next); setCanCreate(data.can_create);
    } catch (cause) { setError(message(cause)); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    if (demo) { setLoading(false); return; }
    void load();
    const controller = new AbortController();
    void api.get('/accounting/purchase-orders/', { headers: { 'X-Accounting-Company': '1' }, signal: controller.signal })
      .then(({ data }) => setSharedOrders(data.orders))
      .catch(() => { if (!controller.signal.aborted) setSharedOrders([]); });
    return () => controller.abort();
  }, [user?.id]);
  const filtered = orders.filter(order => `${order.number} ${order.supplier_name} ${order.supplier_reference}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold text-navy">Purchase Orders</h1><p className="mt-1 text-sm text-slate-500">Supplier orders and expected deliveries.</p></div>{canCreate && <Link className={button} to="/purchase-orders/new"><Plus className="mr-1 inline" size={16} />New Purchase Order</Link>}</div>
    {demo ? <Card><p>Sign in with a Django account to enter and save purchase orders.</p></Card> : <>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
      {sharedOrders.length>0&&<Card><h2 className="mb-3 font-semibold">AccountERP purchase orders</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Order number','Order date','Required date','Supplier','Item','Ordered quantity','Unit price','Discount (%)','Currency'].map(label=><th className="p-2" key={label}>{label}</th>)}</tr></thead><tbody>{sharedOrders.filter(order=>`${order.number} ${order.customer} ${order.item}`.toLowerCase().includes(query.toLowerCase())).map(order=><tr key={order.id} className="border-t">{[order.number,order.date,order.requiredDate,order.customer,order.item,`${order.quantity} ${order.unit}`,order.unitPrice,order.discount,order.currency].map((value,i)=><td className="p-2" key={i}>{value}</td>)}</tr>)}</tbody></table></div></Card>}
      <Card><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-slate-500"><tr>{['PO number', 'Supplier', 'Order date', 'Expected delivery', 'Total before tax', 'Status'].map(label => <th className="p-3" key={label}>{label}</th>)}</tr></thead><tbody>{filtered.map(order => <tr className="border-b" key={order.id}><td className="p-3"><Link className="font-medium text-teal underline" to={`/purchase-orders/${order.id}`}>{order.number}</Link></td><td className="p-3">{order.supplier_name}</td><td className="p-3">{formatDisplayDate(order.order_date)}</td><td className="p-3">{formatDisplayDate(order.delivery_date) || '—'}</td><td className="p-3">{order.currency} {order.total}</td><td className="p-3 capitalize">{order.status.replaceAll('_', ' ')}</td></tr>)}</tbody></table></div>{loading ? <p role="status" className="p-4">Loading purchase orders…</p> : !error && filtered.length === 0 ? <p className="p-6 text-center text-slate-500">{query ? 'No matching loaded orders.' : 'No purchase orders yet.'}</p> : null}{next && <button className="mt-4 underline" disabled={loading} onClick={() => void load(true)}>Load more</button>}</Card>
    </>}
  </div>;
}

export function PurchaseOrderEditor() { return <LegacyPurchaseOrderEditor />; }

export function LegacyPurchaseOrderEditor({ onCreated, onCancel }: { onCreated?: (order: Order) => void; onCancel?: () => void } = {}) {
  const { user } = useAuth();
  const { finishedProducts, finishedCategories, finishedMovements, finishedLoading, finishedError, reloadFinished, rawMaterials, canCreateRawMaterial } = useInventory();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(newDraft);
  const [rawEditor, setRawEditor] = useState<number>();
  const [rates] = useSharedEntry<ExchangeRate[]>('exchange-rates', []);
  const [enteredRate, setEnteredRate] = useState('');
  const rate = draft.currency === 'UGX' ? '1' : enteredRate || masterExchangeRate(rates, draft.currency, 'UGX', draft.order_date);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const update = (key: keyof Omit<Draft, 'lines'>, value: string) => setDraft(previous => ({ ...previous, [key]: value }));
  const patchLine = (index: number, changes: Partial<Line>) => setDraft(previous => ({
    ...previous,
    receipt_method: changes.stock_mode === 'raw' ? 'grn' : previous.receipt_method,
    lines: previous.lines.map((line, i) => i === index ? { ...line, ...changes } : line),
  }));
  const updateLine = (index: number, key: keyof Line, value: string) => patchLine(index, { [key]: value });
  async function save(event: FormEvent) {
    event.preventDefault(); if (saving) return;
    if (draft.lines.some(line => (line.stock_mode === 'existing' && !line.stock_item) || (line.stock_mode === 'raw' && !line.raw_material))) { setError('Choose a stock item for every line.'); return; }
    if (!Number.isFinite(Number(rate)) || Number(rate) <= 0) { setError('Enter a positive exchange rate to UGX.'); return; }
    setError(''); setSaving(true); setAttempted(true);
    try {
      const lines = draft.lines;
      const { data } = await api.post<Order>('/purchase-orders/', { ...draft, lines, exchange_rate_to_ugx: rate, delivery_date: draft.delivery_date || null }, { timeout: 20000 });
      void reloadFinished().catch(() => undefined);
      if (onCreated) onCreated(data);
      else navigate('/purchase-orders', { replace: true });
    } catch (cause) { setError(message(cause)); }
    finally { setSaving(false); }
  }
  if (user?.id.startsWith('demo-')) return <Card><p>Sign in with a Django account to save purchase orders.</p><Link to="/purchase-orders" className="underline">Back to Purchase Orders</Link></Card>;
  if (rawEditor !== undefined) return <Card><RawMaterialQuickCreate openingDate={draft.order_date <= today() ? draft.order_date : today()}
    onCancel={() => setRawEditor(undefined)} onSaved={material => {
      patchLine(rawEditor, { raw_material: material.id, description: material.name, unit: material.unit });
      setRawEditor(undefined);
    }} /></Card>;
  return <form onSubmit={save} className="space-y-6">
    <div>{onCancel ? <button type="button" className="text-sm text-teal underline" disabled={saving} onClick={onCancel}>← Return to GRN</button> : <Link className="text-sm text-teal underline" to="/purchase-orders">← Purchase Orders</Link>}<h1 className="mt-3 text-2xl font-semibold text-navy">New Purchase Order</h1><p className="mt-1 text-sm text-slate-500">Create the supplier order, then record delivery with a Goods Received Note. Totals exclude tax and freight.</p></div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
    {finishedLoading && <p role="status">Loading stock items…</p>}
    {finishedError && <div role="alert" className="rounded-lg bg-red-50 p-3 text-red-700"><p>{finishedError}</p><button type="button" className="underline" onClick={() => void reloadFinished()}>Reload stock</button></div>}
    <fieldset disabled={saving || attempted} className="space-y-6 disabled:opacity-70">
    <Card><h2 className="mb-4 font-semibold text-navy">Supplier & delivery</h2><div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-1 text-sm font-medium text-slate-600"><label htmlFor="purchase-supplier">Supplier name *</label><SupplierPicker id="purchase-supplier" className={input} disabled={saving||attempted} value={draft.supplier_name} onChange={supplier=>setDraft(current=>({...current,supplier_name:supplier?.name??'',supplier_contact:[supplier?.phone,supplier?.email].filter(Boolean).join(' · ').slice(0,200),supplier_address:supplier?.address??''}))} /></div>
      <Field label="Supplier quotation / reference"><input className={input} maxLength={100} value={draft.supplier_reference} onChange={e => update('supplier_reference', e.target.value)} /></Field>
      <Field label="Contact person / phone / email"><input className={input} maxLength={200} value={draft.supplier_contact} onChange={e => update('supplier_contact', e.target.value)} /></Field>
      <Field label="Purchase order date *"><DateInput max={draft.receipt_method === 'immediate' ? today() : undefined} className={input} required value={draft.order_date} onValueChange={dateValue => update('order_date', dateValue)} /></Field>
      <Field label="How will goods be received?"><select className={input} value={draft.receipt_method} onChange={e => update('receipt_method', e.target.value)}><option value="grn">Receive later through a GRN</option><option value="immediate" disabled={!!onCreated || draft.lines.some(line => line.stock_mode === 'raw')}>Receive immediately — add finished goods to Stock now</option></select><span className="text-xs text-slate-500">Raw materials are received through a GRN.</span></Field>
      <Field label="Expected delivery date"><DateInput min={draft.order_date} className={input} value={draft.delivery_date} onValueChange={dateValue => update('delivery_date', dateValue)} /></Field>
      <Field label="Currency code *"><CurrencySelect className={input} value={draft.currency} onChange={value => { setEnteredRate(''); update('currency', value); }} /></Field>
      <Field label="UGX per unit of order currency"><NumberInput className={input} required min="0.0000000001" step="0.0000000001" readOnly={draft.currency === 'UGX'} value={rate} onChange={e => setEnteredRate(e.target.value)} /></Field>
      <Field label="Supplier address"><textarea className={input} value={draft.supplier_address} onChange={e => update('supplier_address', e.target.value)} /></Field>
      <Field label="Delivery address"><textarea className={input} value={draft.delivery_address} onChange={e => update('delivery_address', e.target.value)} /></Field>
    </div></Card>
    <Card><h2 className="mb-4 font-semibold text-navy">Order items</h2><p className="mb-3 text-sm text-slate-500">Choose an exact stock variant, or add a new one manually. New items will be available in From stock on your next purchase.</p><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr>{['Finished-goods item *', 'Unit *', 'Quantity *', 'Unit price *', 'Amount', ''].map((label, i) => <th className="p-2" key={i}>{label}</th>)}</tr></thead><tbody>{draft.lines.map((line, index) => <tr className="align-top" key={index}>
      <td className="min-w-[340px] space-y-3 p-2">
        <select aria-label={`Item ${index + 1} entry mode`} className={input} value={line.stock_mode} onChange={e => patchLine(index, { stock_mode: e.target.value as Line['stock_mode'], stock_item: null, raw_material: null, description: '', unit: '', new_item: e.target.value === 'manual' ? newItem() : undefined })}><option value="existing">Finished goods</option><option value="raw">Raw material</option><option value="manual">Manual entry — new item</option></select>
        {line.stock_mode === 'raw' ? <select aria-label={`Item ${index + 1} raw material`} className={input} required value={line.raw_material ?? ''} onChange={event => {
          const material = rawMaterials.find(item => item.id === event.target.value);
          patchLine(index, { raw_material: material?.id ?? null, description: material?.name ?? '', unit: material?.unit ?? '' });
        }}><option value="">Choose a raw material</option>{rawMaterials.map(material => <option key={material.id} value={material.id}>{material.name} · {material.family} · {material.unit}</option>)}</select> : line.stock_mode === 'existing' ? <>
          <SearchSelect label={`Item ${index + 1} stock item`} value={line.stock_item ? finishedGoodLabel(finishedProducts.find(product => product.id === line.stock_item)!) : line.description} options={finishedProducts.map(product => ({ id: product.id, name: finishedGoodLabel(product), detail: `Stock: ${finishedBalance(product, finishedMovements).currentStock ?? 'Not recorded'} ${product.unit}` }))} onChange={value => patchLine(index, { description: value, stock_item: null, unit: '' })} onSelect={option => { const product = finishedProducts.find(item => item.id === option.id)!; patchLine(index, { description: product.itemDetails || product.subgroup, stock_item: product.id, unit: product.unit }); }} />
          {line.stock_item && <p className="text-xs text-slate-500">Receipts will add quantity to this exact variant.</p>}
        </> : <>
          <input aria-label={`Item ${index + 1} description`} placeholder="New stock item name" className={input} required maxLength={250} value={line.description} onChange={e => updateLine(index, 'description', e.target.value)} />
          <select aria-label={`Item ${index + 1} category`} className={input} value={line.new_item!.category} onChange={e => patchLine(index, { new_item: { ...line.new_item!, category: e.target.value as FinishedCategory } })}>{Object.entries(finishedCategories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
          <div className="grid grid-cols-2 gap-2">{([['subgroup', 'Subgroup', 200], ['size', 'Size', 100], ['brand', 'Brand', 100], ['packing_size', 'Packing size', 100], ['customer', 'Customer / variant', 200]] as const).map(([key, label, max]) => <label key={key} className="space-y-1 text-xs text-slate-500"><span>{label}</span><input aria-label={`Item ${index + 1} ${label}`} placeholder={label} maxLength={max} className={input} value={line.new_item![key]} onChange={e => patchLine(index, { new_item: { ...line.new_item!, [key]: e.target.value } })} /></label>)}</div>
        </>}
        {line.stock_mode === 'raw' && canCreateRawMaterial && <button type="button" className="text-sm underline" onClick={() => setRawEditor(index)}>Add missing raw material</button>}
      </td>
      <td className="w-24 p-2"><input aria-label={`Item ${index + 1} unit`} className={input} required readOnly={line.stock_mode !== 'manual'} maxLength={30} placeholder="ctn" value={line.unit} onChange={e => updateLine(index, 'unit', e.target.value)} /></td>
      <td className="w-32 p-2"><NumberInput aria-label={`Item ${index + 1} quantity`} min="0.001" max="99999999999.999" step="0.001" className={input} required value={line.quantity} onChange={e => updateLine(index, 'quantity', e.target.value)} /></td>
      <td className="w-32 p-2"><NumberInput aria-label={`Item ${index + 1} unit price`} min="0" max="999999999999.99" step="0.01" className={input} required value={line.unit_price} onChange={e => updateLine(index, 'unit_price', e.target.value)} /></td>
      <td className="p-2">{(Number(line.quantity) * Number(line.unit_price)).toFixed(2)}</td><td><button data-button-icon type="button" aria-label={`Remove item ${index + 1}`} disabled={draft.lines.length === 1} onClick={() => setDraft(previous => ({ ...previous, lines: previous.lines.filter((_, i) => i !== index) }))}><Trash2 size={18} /></button></td>
    </tr>)}</tbody></table></div><div className="mt-4 flex flex-wrap justify-between gap-3"><button type="button" className="text-sm text-teal underline" disabled={draft.lines.length >= 100} onClick={() => setDraft(previous => ({ ...previous, lines: [...previous.lines, emptyLine()] }))}>+ Add item</button><p className="font-semibold text-navy">Estimated total: {draft.currency} {draft.lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unit_price), 0).toFixed(2)}</p></div></Card>
    <Card><div className="grid gap-4 md:grid-cols-2"><Field label="Payment terms"><textarea className={input} maxLength={300} placeholder="e.g. 30 days from invoice" value={draft.payment_terms} onChange={e => update('payment_terms', e.target.value)} /></Field><Field label="Notes / specifications"><textarea className={input} value={draft.notes} onChange={e => update('notes', e.target.value)} /></Field></div></Card>
    </fieldset>
    {attempted && !saving && <p className="text-sm text-slate-600">The save may have reached the server. Retry the same details safely, or return to the list and reload to check before entering another order.</p>}
    <div className="flex gap-3 flex-wrap max-w-full"><button className={button} disabled={saving || finishedLoading || !!finishedError}>{saving ? 'Saving…' : attempted ? 'Retry save' : draft.receipt_method === 'immediate' ? 'Save Purchase & Add to Stock' : 'Save Purchase Order'}</button>{onCancel ? <button className="rounded-lg border px-4 py-2 text-sm" type="button" disabled={saving} onClick={onCancel}>Cancel</button> : <Link className="rounded-lg border px-4 py-2 text-sm" to="/purchase-orders">Cancel</Link>}{attempted && !saving && <button type="button" className="text-sm underline" onClick={() => setAttempted(false)}>Edit details</button>}</div>
  </form>;
}

export function PurchaseOrderDetail() {
  const { id } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [exportError,setExportError]=useState('');
  const [exporting,setExporting]=useState<'xlsx'|'pdf'|null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { let active = true; setOrder(null); setError(''); api.get<Order>(`/purchase-orders/${id}/`, { timeout: 15000 }).then(({ data }) => { if (active) setOrder(data); }).catch(cause => { if (active) setError(message(cause)); }); return () => { active = false; }; }, [id, attempt]);
  async function downloadOrder(format:'xlsx'|'pdf'){
    if(!order||exporting)return;
    setExporting(format);setExportError('');
    try{
      let blob:Blob;
      if(format==='pdf'){
        blob=await exportPurchaseOrderPdf(order);
      }else{
        const {default:ExcelJS}=await import('exceljs');
        const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Purchase Order');
        sheet.addRow(['Purchase order',order.number]);sheet.addRow(['Order date',order.order_date]);
        sheet.addRow(['Supplier',order.supplier_name]);sheet.addRow(['Supplier reference',order.supplier_reference]);
        sheet.addRow(['Contact',order.supplier_contact]);sheet.addRow(['Supplier address',order.supplier_address]);
        sheet.addRow(['Delivery address',order.delivery_address]);sheet.addRow(['Expected delivery',order.delivery_date]);
        sheet.addRow(['Currency',order.currency]);sheet.addRow(['Payment terms',order.payment_terms]);
        sheet.addRow(['Notes',order.notes]);sheet.addRow([]);
        sheet.addRow(['Item','Quantity','Unit','Unit price','Amount']).font={bold:true};
        order.lines.forEach(line=>sheet.addRow([line.description,Number(line.quantity),line.unit,Number(line.unit_price),Number(line.quantity)*Number(line.unit_price)]));
        sheet.addRow(['Total before tax','','','',Number(order.total)]).font={bold:true};
        sheet.columns=[{width:42},{width:20},{width:16},{width:20},{width:22}];
        blob=new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      }
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download=`purchase-order-${order.id}.${format}`;link.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(cause){setExportError(message(cause));}
    finally{setExporting(null);}
  }
  return <div className="space-y-6"><Link className="text-sm text-teal underline" to="/purchase-orders">← Purchase Orders</Link>{error ? <Card><p role="alert">{error}</p><button className="underline" onClick={() => setAttempt(value => value + 1)}>Retry</button></Card> : !order ? <p role="status">Loading purchase order…</p> : <>
    <div><h1 className="break-all text-2xl font-semibold text-navy">{order.number}</h1><p className="mt-1 text-sm capitalize text-slate-500">{order.status.replaceAll('_', ' ')} · {formatDisplayDate(order.order_date)}</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" className={button} disabled={!!exporting} onClick={()=>void downloadOrder('xlsx')}>{exporting==='xlsx'?'Preparing Excel…':'Download Excel'}</button><button type="button" className={button} disabled={!!exporting} onClick={()=>void downloadOrder('pdf')}>{exporting==='pdf'?'Preparing PDF…':'Download PDF'}</button>{order.can_receive && <Link className={button} to={`/goods-received-notes/new?po=${order.id}`}>Create Goods Received Note</Link>}</div>{exportError&&<p role="alert" className="mt-2 text-sm text-red-700">{exportError}</p>}</div>
    <Card><dl className="grid gap-4 text-sm md:grid-cols-2">{[['Supplier', order.supplier_name], ['Supplier reference', order.supplier_reference], ['Supplier contact', order.supplier_contact], ['Expected delivery', order.delivery_date], ['Supplier address', order.supplier_address], ['Delivery address', order.delivery_address], ['Payment terms', order.payment_terms], ['Notes', order.notes]].map(([label, value]) => <div key={label}><dt className="text-slate-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap font-medium text-navy">{value || '—'}</dd></div>)}</dl></Card>
    <Card><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Description', 'Quantity', 'Unit', 'Unit price', 'Amount', 'Stock'].map(label => <th className="p-3" key={label}>{label}</th>)}</tr></thead><tbody>{order.lines.map((line, index) => <tr className="border-t" key={index}><td className="p-3">{line.description}</td><td className="p-3">{line.quantity}</td><td className="p-3">{line.unit}</td><td className="p-3">{line.unit_price}</td><td className="p-3">{(Number(line.quantity) * Number(line.unit_price)).toFixed(2)}</td><td className="p-3">{line.stock_posted ? 'Added by immediate receipt' : (line.stock_item || line.raw_material) ? `${line.quantity_received ?? '0'} received · ${line.quantity_remaining ?? line.quantity} outstanding` : 'Earlier entry without stock link'}</td></tr>)}</tbody></table></div><p className="mt-5 text-right font-semibold text-navy">Total before tax: {order.currency} {order.total}{order.currency !== 'UGX' && order.total_ugx && <> · UGX {order.total_ugx}</>}</p><p className="mt-2 text-sm text-slate-500">{order.receipt_method === 'grn' ? 'Stock is added from accepted GRN quantities. Damaged or missing goods do not add to usable stock.' : order.lines.every(line => line.stock_posted) ? 'Immediate purchase receipt has already added these goods to Stock.' : 'Earlier entries are retained without automatically changing stock.'} <Link className="underline" to="/stock">View Stock</Link></p></Card>
  </>}</div>;
}
