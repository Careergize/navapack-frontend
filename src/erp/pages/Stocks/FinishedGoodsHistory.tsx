import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateInput } from '../../../components/DateInput';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { TableSearch } from '@erp/components/ui/TableSearch';
import { useJobCards } from '@erp/context/JobCardsContext';
import { finishedGoodLabel, type FinishedGood, type FinishedGoodsMovement, type FinishedReceiptPricing } from '@erp/lib/finishedGoodsData';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { findWorkItem } from '@erp/lib/parentJobCards';
import { matchesTableSearch } from '@erp/lib/tableSearch';

const cell = 'px-3 py-2';
const number = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 6 });

export function FinishedGoodsHistory({ product, movements, available, latestPricing, onClose }: {
  product: FinishedGood;
  movements: FinishedGoodsMovement[];
  available: number | null;
  latestPricing?: FinishedReceiptPricing;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { cards, load } = useJobCards();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [type, setType] = useState('');
  const [model, setModel] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(25);
  const modelName = (movement: FinishedGoodsMovement) => movement.modelName
    ?? findWorkItem(cards, movement.manufacturingItemId ?? movement.jobCardId ?? '')?.modelName ?? '';
  const kgPerCarton = latestPricing?.kgPerCarton;
  const pricePerCarton = latestPricing && kgPerCarton !== undefined
    ? latestPricing.unitPrice * (latestPricing.priceBasis === 'kg' ? kgPerCarton : 1) : null;
  const models = [...new Set(movements.map(modelName).filter(Boolean))].sort();
  const rows = movements.filter(movement =>
    (!from || movement.date >= from) && (!to || movement.date <= to) &&
    (!type || movement.type === type) && (!model || modelName(movement) === model) &&
    matchesTableSearch(query, [movement.date, formatDisplayDate(movement.date), movement.type, movement.quantity,
      movement.unit, movement.reference, movement.batch, movement.remarks, movement.customer, modelName(movement),
      movement.receiptPricing && Object.values(movement.receiptPricing)])
  ).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} aria-labelledby={title} onCancel={event => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[90vh] w-[min(95vw,72rem)] rounded-xl bg-white p-5 shadow-xl backdrop:bg-black/40">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id={title} className="text-lg font-semibold text-navy">Movement history</h2>
        <p className="text-sm">{finishedGoodLabel(product)}</p>
        {product.dataNotes.length > 0 && <p className="text-xs text-gray-600">{product.dataNotes.join(' ')}</p>}
      </div>
      <button type="button" className="rounded border px-3 py-2" onClick={onClose}>Close</button>
    </div>
    {latestPricing && kgPerCarton !== undefined && pricePerCarton !== null && <p className="mt-2 text-sm text-gray-600">
      Latest receipt: {number(kgPerCarton)} kg per carton ? {latestPricing.currency} {number(pricePerCarton)} per carton
      {available !== null && <> ? Available stock value at that price: {latestPricing.currency} {number(available * pricePerCarton)}</>}
    </p>}
    <div className="my-4 flex flex-wrap items-end gap-3">
      <label>From<DateInput value={from} onValueChange={value => { setFrom(value); setLimit(25); }} className={ENTRY_INPUT} /></label>
      <label>To<DateInput value={to} onValueChange={value => { setTo(value); setLimit(25); }} className={ENTRY_INPUT} /></label>
      <label>Movement<select className={ENTRY_INPUT} value={type} onChange={event => { setType(event.target.value); setLimit(25); }}>
        <option value="">IN and OUT</option><option value="IN">IN only</option><option value="OUT">OUT only</option>
      </select></label>
      {models.length > 0 && <label>Model<select className={ENTRY_INPUT} value={model} onChange={event => { setModel(event.target.value); setLimit(25); }}>
        <option value="">All models</option>{models.map(name => <option key={name}>{name}</option>)}
      </select></label>}
    </div>
    <div tabIndex={0} role="region" aria-label="Scrollable product movements" className="overflow-x-auto rounded border">
      <table data-custom-search className="w-full min-w-[700px] text-left text-sm">
        <thead className="bg-gray-50"><tr>{['Date', 'Movement', 'Quantity', 'Model', 'Reference', 'Customer / Destination']
          .map(label => <th key={label} scope="col" className={cell}>{label}</th>)}</tr></thead>
        <tbody className="divide-y">
          {rows.slice(0, limit).map(movement => {
            const pricing = movement.receiptPricing;
            const kilograms = movement.unit.toLowerCase() === 'ctn' && pricing?.kgPerCarton !== undefined
              ? movement.quantity * pricing.kgPerCarton : movement.quantity;
            const total = pricing ? pricing.unitPrice * (pricing.priceBasis === 'kg' ? kilograms : pricing.cartons ?? movement.quantity) : null;
            return <tr key={movement.id}>
              <td className={cell}>{formatDisplayDate(movement.date)}</td>
              <td className={cell}>{movement.type}</td>
              <td className={cell}>{number(movement.quantity)} {movement.unit}</td>
              <td className={cell}>{modelName(movement) || '—'}</td>
              <td className={cell}>
                {movement.reference || '—'}
                {movement.goodsReceivedNoteId && <Link className="ml-2 underline" to={`/goods-received-notes/${movement.goodsReceivedNoteId}`}>GRN</Link>}
                {movement.purchaseOrderId && <Link className="ml-2 underline" to={`/purchase-orders/${movement.purchaseOrderId}`}>Purchase Order</Link>}
                {movement.salesOrderId && <Link className="ml-2 underline" to={`/sales-orders/${movement.salesOrderId}`}>Sales Order</Link>}
                {movement.jobCardId && <Link className="ml-2 underline" to={`/job-cards/${movement.jobCardId}`}>Job Card</Link>}
                {movement.batch && <p className="text-xs">{movement.batch}</p>}
                {pricing && total !== null && <p className="text-xs">
                  {pricing.cartons !== undefined && pricing.kgPerCarton !== undefined && <>{number(pricing.cartons)} cartons × {number(pricing.kgPerCarton)} kg · </>}
                  {kilograms > 0 && <>{pricing.currency} {number(total / kilograms)} per kg · </>}{pricing.currency} {number(total)} total
                </p>}
                {movement.remarks && <p className="text-xs">{movement.remarks}</p>}
              </td>
              <td className={cell}>{movement.customer || '—'}</td>
            </tr>;
          })}
          {!rows.length && <tr><td colSpan={6} className="p-4">No movements match your filters.</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
      <TableSearch label="Search movements" onSearch={value => { setQuery(value); setLimit(25); }} />
      <div className="flex items-center gap-3 text-sm">
        <span aria-live="polite">Showing {Math.min(limit, rows.length)} of {rows.length}</span>
        {rows.length > limit && <button type="button" className="underline" onClick={() => setLimit(limit + 25)}>Show more</button>}
      </div>
    </div>
  </dialog>;
}
