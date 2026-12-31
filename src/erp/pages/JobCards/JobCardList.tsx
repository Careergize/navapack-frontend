import { DateInput } from '../../../components/DateInput';
import { NewManualJobCard } from './NewManualJobCard';
import { useAuth } from '@erp/context/AuthContext';
import { workItems } from '@erp/lib/parentJobCards';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Card } from '@erp/components/ui/Card';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { StatusBadge } from '@erp/components/ui/StatusBadge';
import { useJobCards } from '@erp/context/JobCardsContext';
import { useSalesOrders } from '@erp/context/SalesOrdersContext';
import { workflowRequest } from '@erp/lib/productionWorkflowApi';
import { useInventory } from '@erp/context/InventoryContext';
import { jobCardEligibleItems } from '@erp/lib/jobOrderEligibility';
import { JOB_STATUS_LABELS, currentLocation, filterJobCards, fmtQuantity, isDelayed, jobSummary, orderedStages, productionTotals, type JobFilters } from '@erp/lib/jobCards';
import { JOB_BUTTON, JobFields, JobProgress, JobStatus, jobDate } from './JobCardUI';

const emptyFilters: JobFilters = { query: '', status: 'all', department: 'all', stage: 'all', from: '', to: '' };
export function JobCardList() {
  const navigate = useNavigate();
  const [lookup, setLookup] = useState('');
  const [lookupError, setLookupError] = useState('');
  const { cards, loading, workflowError, load } = useJobCards();
  const { orders, loading: ordersLoading, loadError: ordersError, reloadOrders } = useSalesOrders();
  const { finishedProducts, finishedMovements, finishedLoading, finishedError } = useInventory();
  const approvedOrders = orders.filter(order => !!order.salesOrderApproval || order.status === 'Approved');
  const { user } = useAuth(); const [myQueue, setMyQueue] = useState(true);
  const [creatingOrder, setCreatingOrder] = useState<string | null>(null);
  const [createError, setCreateError] = useState('');
  const canCreate = !!user && ['admin', 'receptionist'].includes(user.role);
  const createForOrder = async (id: string) => {
    if (creatingOrder || !canCreate) return;
    setCreatingOrder(id); setCreateError('');
    try {
      await workflowRequest(`orders/${id.replace('wf-order-', '')}/allocate/`, {});
      await Promise.all([load(), reloadOrders()]);
    } catch (error) { setCreateError(error instanceof Error ? error.message : 'Unable to create Job Card.'); }
    finally { setCreatingOrder(null); }
  };
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') { void load(); void reloadOrders(); } };
    refresh(); const timer = window.setInterval(refresh, 30000); window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [load, reloadOrders]);
  const locations = cards.flatMap(workItems).map(currentLocation);
  const departments = [...new Set(locations.map(location => location.department))].sort();
  const stages = [...new Set(locations.map(location => location.stage))].sort();
  const assignedToMe = (card: typeof cards[number]) => workItems(card).some(item =>
    orderedStages(item).some(stage => stage.assignedOperatorId === user?.id && stage.status !== 'Completed'));
  const departmentCards = myQueue && user?.role === 'production_manager'
    ? cards.filter(c => ['Draft', 'PendingApproval'].includes(c.status) || assignedToMe(c))
    : myQueue && user?.role === 'production_operator' ? cards.filter(assignedToMe)
    : myQueue && user?.role === 'store_keeper' ? cards.filter(c => workItems(c).some(item =>
      item.status === 'ReadyForStock' || (['StoreIssuePending', 'Approved', 'MaterialIssued'].includes(item.status) && !item.storeIssueComplete))) : cards;
  // A search by job number must also find cards outside the signed-in user's queue.
  const filtered = filterJobCards(filters.query.trim() ? cards : departmentCards, filters);
  const update = (key: keyof JobFilters, value: string) => setFilters(current => ({ ...current, [key]: value }));
  return <div className="space-y-6">{workflowError && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{workflowError}</p>}<button className={JOB_BUTTON} onClick={() => { void load(); void reloadOrders(); }}>Reload shared Job Cards</button>
    <header>{['admin', 'receptionist'].includes(user?.role ?? '') && <button className={JOB_BUTTON} onClick={() => setCreating(true)}>Create Job Card</button>}{creating && <NewManualJobCard onClose={() => setCreating(false)} />}<h1 className="text-2xl font-semibold text-navy">Job Cards</h1><p className="mt-1 text-sm text-gray-500">Produce existing or new products, and track materials and production.</p></header>
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      const reference = lookup.trim().toLowerCase();
      const card = cards.find(job => job.jobCardNumber.toLowerCase() === reference);
      if (card) navigate(`/job-cards/${card.id}?sheet=1`);
      else setLookupError('No Job Card matches that number.');
    }}>
      <label className="text-sm">Job sheet number<input required value={lookup} className={ENTRY_INPUT}
        onChange={event => { setLookup(event.target.value); setLookupError(''); }} /></label>
      <button type="submit" disabled={loading} className={JOB_BUTTON}>Open job sheet</button>
      {lookupError && <p role="alert" className="text-sm text-red-700">{lookupError}</p>}
    </form>
    <section aria-label="Job card summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{jobSummary(cards).map(([label, count]) => <Card key={label}><p className="text-sm text-gray-500">{label}</p><p className={`mt-1 text-2xl font-semibold ${label === 'Delayed' && count ? 'text-amber-700' : 'text-navy'}`}>{count}</p></Card>)}</section>
    <Card><section aria-label="Approved Sales Orders" className="space-y-3">
      <h2 className="font-semibold text-navy">Approved Sales Orders</h2>
      {createError && <p role="alert" className="text-red-700">{createError}</p>}
      {ordersLoading ? <p role="status">Loading approved Sales Orders…</p> : ordersError ? <p role="alert" className="text-red-700">{ordersError}</p> : approvedOrders.length === 0 ? <p className="text-sm text-gray-500">No approved Sales Orders found.</p> :
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-gray-500"><th className="p-2">Sales Order</th><th className="p-2">Customer</th><th className="p-2">Date</th><th className="p-2">Job Card</th></tr></thead>
          <tbody>{approvedOrders.map(order => {
            const linked = cards.filter(card => card.salesOrderId === order.id || order.jobCardIds.includes(card.id));
            return <tr key={order.id} className="border-b"><td className="p-2"><Link className="text-navy underline" to={`/sales-orders/${order.id}`}>{order.orderNumber}</Link></td><td className="p-2">{order.customerName}</td><td className="p-2">{jobDate(order.date)}</td>
              <td className="p-2">{linked.length ? linked.map(card => <Link key={card.id} className="mr-3 text-navy underline" to={`/job-cards/${card.id}`}>{card.jobCardNumber}</Link>) : finishedLoading || finishedError ? <span className="text-gray-500">Stock check unavailable</span> : jobCardEligibleItems(order.items, finishedProducts, finishedMovements).length > 0 ? (canCreate ? <button type="button" className={JOB_BUTTON} disabled={!!creatingOrder} onClick={() => void createForOrder(order.id)}>{creatingOrder === order.id ? 'Creating…' : 'Create Job Card'}</button> : <span className="text-gray-500">Awaiting Job Card creation</span>) : <span className="text-gray-500">No eligible manufacturing items</span>}</td></tr>;
          })}</tbody></table></div>}
    </section></Card>
    <p className="text-xs text-gray-500">Job Cards are loaded from the server, including their Sales Order links, PM decisions and Store Issues.</p>{['production_manager', 'production_operator', 'store_keeper'].includes(user?.role ?? '') && <label className="text-sm"><input type="checkbox" checked={myQueue} onChange={e => setMyQueue(e.target.checked)}/> My assigned work / department queue</label>}
    <Card><div className="flex flex-wrap items-end gap-3"><div className="relative min-w-0 w-full flex-1 sm:min-w-[200px]"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input aria-label="Search job cards" type="search" placeholder="Job card, sales order, customer or product" value={filters.query} onChange={e => update('query', e.target.value)} className={`${ENTRY_INPUT} pl-9`} /></div>
      <label className="w-full text-xs text-gray-500 sm:w-auto">Status<select aria-label="Job status filter" value={filters.status} onChange={e => update('status', e.target.value)} className={`${ENTRY_INPUT} mt-1`}><option value="all">All statuses</option>{Object.entries(JOB_STATUS_LABELS).filter(([id]) => id !== 'Issued').map(([id, label]) => <option key={id} value={id}>{label}</option>)}<option value="Delayed">Delayed</option></select></label>
      <label className="w-full text-xs text-gray-500 sm:w-auto">Department<select aria-label="Department filter" value={filters.department} onChange={e => update('department', e.target.value)} className={`${ENTRY_INPUT} mt-1`}><option value="all">All departments</option>{departments.map(name => <option key={name}>{name}</option>)}</select></label>
      <label className="w-full text-xs text-gray-500 sm:w-auto">Current stage<select aria-label="Production stage filter" value={filters.stage} onChange={e => update('stage', e.target.value)} className={`${ENTRY_INPUT} mt-1`}><option value="all">All stages</option>{stages.map(name => <option key={name}>{name}</option>)}</select></label>
      <label className="w-full text-xs text-gray-500 sm:w-auto">Created from<DateInput aria-label="Created from" max={filters.to || undefined} value={filters.from} onValueChange={dateValue => update('from', dateValue)} className={`${ENTRY_INPUT} mt-1`} /></label><label className="w-full text-xs text-gray-500 sm:w-auto">Created to<DateInput aria-label="Created to" min={filters.from || undefined} value={filters.to} onValueChange={dateValue => update('to', dateValue)} className={`${ENTRY_INPUT} mt-1`} /></label><button className={JOB_BUTTON} onClick={() => setFilters(emptyFilters)}>Clear Filters</button>
    </div>{filters.from && filters.to && filters.from > filters.to && <p role="alert" className="mt-3 text-sm text-amber-700">Choose an end date on or after the start date.</p>}</Card>
    {loading && <p role="status" className="text-sm text-gray-500">Loading job cards…</p>}
    <p aria-live="polite" className="text-xs text-gray-500">Showing {filtered.length} of {cards.length} job cards</p>
    <div className="space-y-4">{filtered.map(card => {
      const location = currentLocation(card), totals = productionTotals(card);
      const latest = orderedStages(card).filter(s => s.required && s.kind === 'production' && s.outputQuantity !== null).at(-1);
      return <Link key={card.id} to={`/job-cards/${card.id}`} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy" aria-label={`View ${card.jobCardNumber}`}><Card className={`space-y-4 transition-shadow hover:shadow-md ${isDelayed(card) ? 'ring-1 ring-amber-300' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-navy">{card.jobCardNumber}</h2><p className="mt-1 break-words text-sm text-gray-500">{card.salesOrderNumber ?? (card.origin === 'production_for_stock' ? 'Manual production · No Sales Order' : 'Sales order not recorded')} · {card.customerName ?? 'Customer not recorded'}</p></div><div className="flex flex-wrap gap-2"><JobStatus card={card} />{isDelayed(card) && <StatusBadge status="Delayed" />}</div></div>
        {card.manufacturingItems ? <div className="space-y-4">{card.manufacturingItems.map(item => <div key={item.id}><p className="text-sm font-medium text-navy">{item.product} · {item.modelName} · {fmtQuantity(item.qty, item.unit)} · {currentLocation(item).department} / {currentLocation(item).stage}</p><JobProgress card={item} compact /></div>)}<p className="text-xs text-gray-500">Due: {jobDate(card.requiredDate)} · {card.manufacturingItems.length} manufacturing items</p></div> : <JobFields fields={[["Model / Product", [card.modelName, card.product !== card.modelName ? card.product : ''].filter(Boolean).join(' · ')], ['Order Quantity', fmtQuantity(card.qty, card.unit)], ['Current Department', location.department], ['Current Production Stage', location.stage], ['Output / Produced Quantity', fmtQuantity(latest?.outputQuantity, latest?.outputUnit)], ['Waste Quantity', totals.waste], ['Required / Due Date', jobDate(card.requiredDate)]]} />}
        {!card.manufacturingItems && <JobProgress card={card} compact />}<p className="text-right text-sm font-medium text-navy">View Details →</p>
      </Card></Link>;
    })}{!loading && !workflowError && !filtered.length && <Card><p className="py-6 text-center text-sm text-gray-500">{cards.length ? 'No Job Cards match your search and filters.' : 'No Job Cards have been created yet. Create one manually or allocate from a saved Sales Order.'}</p></Card>}</div>
  </div>;
}
