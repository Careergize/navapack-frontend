import { NumberInput } from '@erp/components/ui/NumberInput';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCommercial } from '@erp/context/CommercialContext';
import { useInventory } from '@erp/context/InventoryContext';
import { useInvoices } from '@erp/context/InvoicesContext';
import { useSalesOrders } from '@erp/context/SalesOrdersContext';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { amountInWords } from '@erp/lib/invoices';
import { deliveryVat } from '@erp/lib/deliveryVat';

export function DispatchPrint() {
  const { id, dispatchId } = useParams();
  const { ledger } = useInventory();
  const { invoices } = useInvoices();
  const { company } = useCommercial();
  const { getOrders } = useSalesOrders();
  const [showVat, setShowVat] = useState(true);
  const [vatEnabled, setVatEnabled] = useState(false);
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [inclusive, setInclusive] = useState(false);
  const order = getOrders().find(row => row.id === id);
  const dispatch = ledger.dispatches.find(row => row.id === dispatchId && row.orderId === id);
  const linked = invoices.find(invoice => invoice.dispatchIds.includes(dispatchId ?? ''));
  const invoice = linked?.dispatchIds.length === 1 ? linked : undefined;
  const currency = linked?.currency ?? order?.currency ?? '';
  const price = (value: number) => `${currency} ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (!order || !dispatch) return <p role="status">Loading saved delivery note…</p>;
  const item = order.items?.find(row => row.id === dispatch.itemId);
  const led = invoice?.led ?? 0;
  const vat = invoice?.tax ?? 0;
  const manual = invoice ? null : deliveryVat(amount, rate, vatEnabled, inclusive);
  const total = invoice?.total ?? manual?.total;
  const invalid = !invoice && (vatEnabled || amount !== '') && !manual;

  return <section className="drn-document mx-auto max-w-4xl space-y-4">
    <div className="print:hidden flex flex-wrap items-center gap-4">
      <Link className="underline" to={`/sales-orders/${order.id}`}>Back to Sales Order</Link>
      {invoice && <label><input type="checkbox" checked={showVat} onChange={event => setShowVat(event.target.checked)} /> Show VAT breakdown</label>}
      <button type="button" disabled={invalid} className="rounded border px-3 py-2" onClick={() => window.print()}>Print delivery note</button>
    </div>
    {!invoice && <div className="print:hidden flex flex-wrap items-end gap-3 rounded border p-3 text-sm">
      <label>{vatEnabled && inclusive ? 'VAT-inclusive amount' : 'Amount'} ({currency})
        <NumberInput className="block rounded border px-2 py-1" min="0" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} />
      </label>
      <label><input type="checkbox" checked={vatEnabled} onChange={event => setVatEnabled(event.target.checked)} /> Enable VAT</label>
      {vatEnabled && <>
        <label>Amount entered<select className="block rounded border px-2 py-1" value={inclusive ? 'gross' : 'net'} onChange={event => setInclusive(event.target.value === 'gross')}>
          <option value="net">Before VAT</option><option value="gross">VAT included</option>
        </select></label>
        <label>VAT rate (%)<NumberInput className="block rounded border px-2 py-1" min="0" max="100" step="any" value={rate} onChange={event => setRate(event.target.value)} /></label>
      </>}
      {invalid && <p role="alert">Enter a valid amount{vatEnabled ? ' and VAT rate' : ''} before printing.</p>}
    </div>}
    <h1 className="text-center text-xl font-semibold">Delivery Note</h1>
    <div className="grid grid-cols-2 gap-4 border p-4 text-sm">
      <div><h2 className="font-semibold">{invoice?.seller || company.legalName}</h2>
        <p className="whitespace-pre-line">{invoice?.sellerAddress || company.address}</p>
        <p>TIN {invoice?.sellerTax || company.tin}</p><p>{invoice?.email || company.email}</p></div>
      <div><p>Delivery Note {dispatch.challan}</p><p>Dispatch {dispatch.number}</p>
        <p>Dated {formatDisplayDate(dispatch.date)}</p><p>Sales Order {order.orderNumber}</p><p>{dispatch.status}</p></div>
      <div><h2 className="font-semibold">Consignee</h2><p>{order.customerName}</p>
        <p className="whitespace-pre-line">{invoice?.deliveryAddress || order.customerContact?.deliveryAddress}</p></div>
      <div><p>Destination {dispatch.destination}</p><p>Vehicle {dispatch.vehicle || '—'}</p>
        {linked && <p>Invoice reference {linked.number}</p>}</div>
    </div>
    <table className="w-full border text-left text-sm" data-custom-search>
      <thead><tr>{['Description', 'Batch', 'Quantity', 'Unit', ...(total !== undefined ? ['Total'] : [])].map(label =>
        <th key={label} scope="col" className="border p-2">{label}</th>)}</tr></thead>
      <tbody><tr>{[item?.itemName ?? dispatch.productId, dispatch.batch, dispatch.quantity, dispatch.unit,
        ...(total !== undefined ? [price(total)] : [])].map((value, index) => <td key={index} className="border p-2">{value}</td>)}</tr></tbody>
    </table>
    {invoice && <>
      <dl className="ml-auto max-w-sm space-y-1 rounded border p-3 text-sm">
        {showVat && <>
          <div className="flex justify-between gap-3"><dt>Net before VAT and LED</dt><dd>{price(invoice.total - vat - led)}</dd></div>
          <div className="flex justify-between gap-3"><dt>VAT ({invoice.taxRate}%)</dt><dd>{price(vat)}</dd></div>
          {led !== 0 && <div className="flex justify-between gap-3"><dt>LED</dt><dd>{price(led)}</dd></div>}
        </>}
        <div className="flex justify-between gap-3 font-semibold"><dt>Total</dt><dd>{price(invoice.total)}</dd></div>
      </dl>
      <p className="text-sm">{amountInWords(invoice.total, invoice.currency)}</p>
    </>}
    {manual && <dl className="ml-auto max-w-sm space-y-1 rounded border p-3 text-sm">
      {vatEnabled && <>
        <div className="flex justify-between gap-3"><dt>Amount before VAT</dt><dd>{price(manual.net)}</dd></div>
        <div className="flex justify-between gap-3"><dt>VAT ({rate}%)</dt><dd>{price(manual.tax)}</dd></div>
      </>}
      <div className="flex justify-between gap-3 font-semibold"><dt>Total</dt><dd>{price(manual.total)}</dd></div>
    </dl>}
    {linked && !invoice && <p className="text-sm">This invoice covers multiple dispatches. See invoice {linked.number} for the combined amounts and tax breakdown.</p>}
    {dispatch.remarks && <p className="text-sm">{dispatch.remarks}</p>}
    <div className="flex justify-between gap-4 border-t pt-6 text-sm"><p>Received by __________________</p><p>Authorised signatory __________________</p></div>
    <style>{'@media print { body:has(.drn-document) aside, body:has(.drn-document) header, body:has(.drn-document) nav { display: none !important; } body:has(.drn-document) main { width: 100% !important; padding: 0 !important; } @page { size: A4; margin: 14mm; } }'}</style>
  </section>;
}
