import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useAuth } from '@erp/context/AuthContext';
import { useJobCards } from '@erp/context/JobCardsContext';
import { findWorkItem, workItems } from '@erp/lib/parentJobCards';
import { JobCosting } from '../JobCards/JobCosting';
import { useCosting } from '@erp/context/CostingContext';
import type { JobCard } from '@erp/types';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';

function LegacyCostReview({ card }: { card: JobCard }) {
  const { estimates } = useCosting();
  const { recalculate } = useJobCards();
  const [estimateId, setEstimateId] = useState(card.estimateId ?? '');
  const [message, setMessage] = useState('');
  const { user } = useAuth();
  if (!card.estimateId || card.approval || !['admin', 'production_manager'].includes(user?.role ?? '')) return null;
  return <section className="space-y-3 rounded border p-4"><h2 className="font-semibold">Review linked estimate</h2>
    <select className={ENTRY_INPUT} value={estimateId} onChange={e => setEstimateId(e.target.value)}>
      <option value="">Select approved estimate</option>
      {estimates.filter(e => e.input.orderId === card.salesOrderId && e.input.itemId === card.salesOrderItemId && e.status === 'Approved')
        .map(e => <option key={e.id} value={e.id}>{e.number} · Revision {e.revision}</option>)}
    </select>
    <button disabled={!estimateId} className="rounded border px-3 py-2" onClick={() => {
      try { recalculate(card.id, estimateId); setMessage('Requirements recalculated.'); }
      catch (e) { setMessage(e instanceof Error ? e.message : 'Unable to recalculate.'); }
    }}>Recalculate requirements</button>{message && <p role="status">{message}</p>}
  </section>;
}

export function ProductionCostReview() {
  const { user } = useAuth();
  const { id } = useParams();
  const { cards, loading, workflowError, loadDetail } = useJobCards();
  const permitted = ['admin', 'accounts', 'production_manager', 'receptionist'].includes(user?.role ?? '');
  useEffect(() => { if (permitted) void loadDetail(id ?? ''); }, [id, permitted, loadDetail]);
  if (!permitted) return <Navigate to="/" replace />;
  if (loading) return <p role="status">Loading production cost reviews…</p>;
  if (workflowError) return <p role="alert">{workflowError}</p>;
  const card = id ? findWorkItem(cards, id) : undefined;
  if (id) return <div className="space-y-4"><Link className="underline" to="/production-cost-review">Back to cost review</Link>
    {card ? <><JobCosting card={card} /><LegacyCostReview key={card.id} card={card} /></> : <p>Job Card reference not found.</p>}</div>;
  const pending = cards.flatMap(workItems).filter(item => (item.plannedCosting && item.plannedCosting.status !== 'Approved') || (!item.persistedWorkflow && item.estimateId && !item.approval));
  return <section className="space-y-4"><h1 className="text-2xl font-semibold text-navy">Production cost review</h1>
    <p className="text-sm text-gray-600">Review and approve planned costs here. Cost figures stay outside the Job Card.</p>
    {pending.length ? pending.map(item => <div key={item.id} className="rounded border p-3">
      <Link className="text-navy underline" to={'/production-cost-review/' + item.id}>{item.jobCardNumber} · {item.product || item.modelName}</Link>
      <span className="ml-3 text-sm text-gray-600">{item.plannedCosting?.status}</span>
    </div>) : <p>No pending cost reviews.</p>}
  </section>;
}
