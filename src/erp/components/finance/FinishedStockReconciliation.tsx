import { useState } from 'react';
import { api } from '@erp/lib/api';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { inventoryError } from '@erp/lib/rawInventoryApi';
import { matchesTableSearch } from '@erp/lib/tableSearch';
import { TableSearch } from '@erp/components/ui/TableSearch';

type Row = {
  id: string;
  product: string;
  unit: string;
  physical: string | null;
  reserved: string | null;
  available: string | null;
  posted: string | null;
  postedUnit: string | null;
  difference: string | null;
  pending: number;
  issues: string[];
};

export function FinishedStockReconciliation() {
  const [report, setReport] = useState<{ date: string; rows: Row[] }>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [exceptionsOnly, setExceptionsOnly] = useState(true);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(50);

  async function load() {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.get<{ date: string; rows: Row[] }>('/accounting/finished-stock-reconciliation/');
      setReport(data);
      setLimit(50);
    } catch (cause) {
      setError(inventoryError(cause));
    } finally {
      setLoading(false);
    }
  }

  const rows = (report?.rows ?? []).filter(row => (!exceptionsOnly || row.issues.length > 0)
    && matchesTableSearch(query, Object.values(row)));
  const headers = ['Product', 'Unit', 'Physical', 'Reserved', 'Available', 'Posted', 'Difference', 'Pending', 'Exceptions'];

  return <section aria-label="Finished Goods reconciliation" className="space-y-4 rounded border bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold">Finished Goods reconciliation</h2>
      <button type="button" className="rounded border px-3 py-2" disabled={loading} onClick={() => void load()}>
        {loading ? 'Comparing stock…' : report ? 'Refresh comparison' : 'Compare stock'}
      </button>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {report && <>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p>Compared on {formatDisplayDate(report.date)}. Difference is physical stock minus posted quantity.</p>
        <label><input type="checkbox" checked={exceptionsOnly}
          onChange={event => { setExceptionsOnly(event.target.checked); setLimit(50); }} /> Exceptions only</label>
      </div>
      <div tabIndex={0} role="region" aria-label="Scrollable reconciliation results" className="max-w-full overflow-x-auto">
        <table data-custom-search className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-gray-50"><tr>{headers.map(label => <th key={label} scope="col" className="px-3 py-2">{label}</th>)}</tr></thead>
          <tbody className="divide-y">{rows.slice(0, limit).map(row => <tr key={row.id}>
            <th scope="row" className="px-3 py-2">{row.product}<span className="block text-xs font-normal">{row.id}</span></th>
            {[row.unit, row.physical, row.reserved, row.available,
              row.posted === null ? null : [row.posted, row.postedUnit].filter(Boolean).join(' '),
              row.difference, row.pending, row.issues.join(', ')].map((value, index) =>
              <td key={index} className="px-3 py-2">{value ?? '—'}</td>)}
          </tr>)}</tbody>
        </table>
        {!rows.length && <p className="px-3 py-4 text-sm">No rows match these filters.</p>}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <TableSearch label="Search reconciliation" onSearch={value => { setQuery(value); setLimit(50); }} />
        <div className="flex items-center gap-3 text-sm">
          <span aria-live="polite">Showing {Math.min(limit, rows.length)} of {rows.length}</span>
          {limit < rows.length && <button type="button" className="underline" onClick={() => setLimit(limit + 50)}>Show more</button>}
        </div>
      </div>
    </>}
  </section>;
}
