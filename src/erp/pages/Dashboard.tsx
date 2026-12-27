import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { useEffect } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSalesOrders } from '@erp/context/SalesOrdersContext';
import { useJobCards } from '@erp/context/JobCardsContext';
import { useInventory } from '@erp/context/InventoryContext';
import { useCosting } from '@erp/context/CostingContext';
import { useQuality } from '@erp/context/QualityContext';
import { useQuotations } from '@erp/context/QuotationsContext';
import { useAuth } from '@erp/context/AuthContext';
import { StockAlerts } from '@erp/components/StockIntelligence';
import { salesMetrics } from '@erp/lib/operations';
import { workItems } from '@erp/lib/parentJobCards';
import { FINISHED_GOODS, finishedBalance } from '@erp/lib/finishedGoodsData';
import { rawMaterialBalance } from '@erp/lib/rawMaterialData';
import { today } from '@erp/lib/salesOrders';
import { canViewQC, subjectHeld } from '@erp/lib/quality';
import { effectiveQuotationStatus, QUOTATION_VIEW_ROLES } from '@erp/lib/quotations';
const grouped=(rows:{unit:string;quantity:number|null}[])=>{const sums:Record<string,number>={};let unknown=0;rows.forEach(r=>{if(r.quantity===null)unknown++;else sums[r.unit]=(sums[r.unit]??0)+r.quantity;});return Object.entries(sums).map(([u,n])=>`${n.toLocaleString()} ${u}`).join(' · ')+(unknown?` · ${unknown} unknown balances`:'');};
const money=(values:Record<string,number>)=>Object.entries(values).map(([c,n])=>`${n.toLocaleString()} ${c}`).join(' · ')||'No recorded confirmed value';
function Stats({ title, values, link, lead = false }: {
  title: string; values: Record<string, string | number>; link: string; lead?: boolean;
}) {
  return <section className={lead ? 'operations-register operations-register--production' : 'operations-register'}>
    <h2><Link to={link}>{title}<ArrowUpRight size={16} aria-hidden="true" /></Link></h2>
    <dl>{Object.entries(values).map(([label, value]) => <div key={label}>
      <dt>{label}</dt><dd>{typeof value === 'number' ? value.toLocaleString() : value}</dd>
    </div>)}</dl>
  </section>;
}

export function Dashboard(){
 const {orders}=useSalesOrders(),{cards,load}=useJobCards(),inv=useInventory(),cost=useCosting(),q=useQuality(),quotes=useQuotations(),{user}=useAuth();useEffect(()=>{void load();},[load]);
 const m=salesMetrics(orders,cards,inv.ledger),items=cards.flatMap(workItems),date=today(),stages=items.flatMap(j=>j.productionStages??[]);
 const commercial=QUOTATION_VIEW_ROLES.includes(user?.role??''),costAccess=['admin','accounts','production_manager'].includes(user?.role??'');
 const latest=cost.stockPrices.filter(p=>!cost.stockPrices.some(n=>n.productId===p.productId&&n.batch===p.batch&&n.revision>p.revision));
 const sum=(key:'estimatedCOP'|'vat'|'selectedLED'|'profit')=>latest.reduce((s,p)=>s+p.breakdown[key],0).toLocaleString()+' UGX';
 const canPlan = ['admin', 'store_keeper', 'production_manager', 'project_manager', 'accounts'].includes(user?.role ?? '');
 const pendingWork = [
   { label: 'Pending sales orders', count: m.pending, to: '/sales-orders', visible: commercial },
   { label: 'Job cards awaiting approval', count: cards.filter(card => ['Draft', 'PendingApproval'].includes(card.status)).length, to: '/job-cards', visible: ['admin', 'receptionist', 'production_manager', 'store_keeper', 'production_operator'].includes(user?.role ?? '') },
   { label: 'Inspections due today', count: q.inspections.filter(inspection => inspection.date === date && inspection.status === 'Draft').length, to: '/qc', visible: canViewQC(user?.role) },
   { label: 'Items ready for stock receipt', count: items.filter(item => item.status === 'ReadyForStock').length, to: '/stock', visible: ['admin', 'store_keeper'].includes(user?.role ?? '') },
 ].filter(item => item.visible);

 return <div className="operations-dashboard">
   <header className="operations-heading">
     <div>
       <p className="operations-date">{formatDisplayDate(date)}</p>
       <h1>Operations dashboard</h1>
       <p>Sales, factory output and stock balances</p>
     </div>
     {canPlan && <Link className="operations-action" to="/procurement">Procurement planner <ArrowUpRight size={16} aria-hidden="true" /></Link>}
   </header>
   <p className="operations-data-note">This session may include sample records. Quantities are grouped by unit and values by currency. Dispatch value is tracked separately from invoiced revenue.</p>
   {pendingWork.length > 0 && <section className="operations-queue" aria-labelledby="pending-work">
     <h2 id="pending-work">Pending work</h2>
     <ul>{pendingWork.map(({ label, count, to }) => <li key={to}>
       <Link to={to}><span>{label}</span><strong>{count.toLocaleString()}</strong><ArrowUpRight size={16} aria-hidden="true" /></Link>
     </li>)}</ul>
   </section>}
   <div className="operations-register-grid">
 {['admin','accounts','project_manager','production_manager'].includes(user?.role??'')&&<section className="operations-register operations-accounting"><h2><Link to="/account-erp">AccountERP<ArrowUpRight size={16} aria-hidden="true" /></Link></h2><p>Review invoices, balances, payments and the posting queue.</p></section>}{commercial&&<Stats title="Sales" link="/sales-orders" values={{'Sales Orders':m.total,'Products / unlinked lines':m.products,'Ordered quantities':Object.entries(m.units).map(([u,n])=>`${n} ${u}`).join(' · ')||'None','Confirmed order value':money(m.confirmed),'Dispatched commercial value':money(m.dispatched),'Pending orders':m.pending,'Partially dispatched':m.partial,'Completed / dispatched':m.completed,'Require manufacturing':m.manufacturing,'Linked parent Job Cards':m.linkedCards,'Unloaded references':m.unloadedCardReferences,'Quotations awaiting response':quotes.quotations.filter(q=>!quotes.quotations.some(n=>n.rootId===q.rootId&&n.revision>q.revision)&&effectiveQuotationStatus(q)==='Sent').length}}/>}
 <Stats lead title="Production" link="/job-cards" values={{'Active parent cards':cards.filter(c=>c.status!=='Completed').length,'Pending parent approvals':cards.filter(c=>['Draft','PendingApproval'].includes(c.status)).length,'Items in production':items.filter(c=>c.status==='InProduction').length,'Completed parent cards':cards.filter(c=>c.status==='Completed').length,'Delayed items':items.filter(c=>c.requiredDate&&c.requiredDate<date&&c.status!=='Completed').length,"Today's final-stage output":grouped(items.flatMap(c=>{const s=(c.productionStages??[]).filter(s=>s.kind==='production'&&s.required).sort((a,b)=>a.sequence-b.sequence).at(-1);return s?.completedAt?.slice(0,10)===date?[{quantity:s.outputQuantity,unit:s.outputUnit}]:[]}))||'None recorded','Recorded production waste':grouped(stages.map(s=>({quantity:s.wasteQuantity,unit:s.wasteUnit})))||'None recorded'}}/>
 <Stats title="Stock balances" link="/stock" values={{'Finished Goods':grouped(FINISHED_GOODS.map(p=>({unit:p.unit,quantity:finishedBalance(p,inv.finishedMovements).currentStock}))),'Raw Materials':inv.rawLoading?'Loading saved inventory':inv.rawError?'Inventory unavailable':grouped(inv.rawMaterials.map(p=>({unit:p.unit,quantity:rawMaterialBalance(p,inv.rawMovements).currentStock}))),'Pending finished receipt items':items.filter(c=>c.status==='ReadyForStock').length,'Recent Stock OUT (today)':inv.finishedMovements.filter(m=>m.type==='OUT'&&m.date===date).length}}/><div className="operations-stock-alerts"><StockAlerts compact /></div>
 {costAccess&&<Stats title="Costing" link="/costing" values={{'Saved product/batch snapshots':latest.length,'Estimated COP':sum('estimatedCOP'),'Recorded actual COP':latest.some(s=>s.actualCOP!==undefined)?latest.filter(s=>s.actualCOP!==undefined).reduce((n,s)=>n+s.actualCOP!,0).toLocaleString()+' UGX':'Actual Cost Not Available','Actual cost coverage':`${latest.filter(s=>s.actualCOP!==undefined).length} of ${latest.length} snapshots`,'Profit / markup amounts':sum('profit'),'VAT':sum('vat'),'LED':sum('selectedLED'),'Recorded variance':latest.filter(s=>s.actualCOP!==undefined).reduce((n,s)=>n+s.actualCOP!-s.breakdown.estimatedCOP,0).toLocaleString()+' UGX (covered snapshots only)','Approved estimates':cost.estimates.filter(e=>e.status==='Approved').length}}/>}
 <Stats title="Batch traceability" link="/track-trace" values={{'Recent batch movements (today)':inv.finishedMovements.filter(m=>m.date===date&&m.batch).length,'Items under production':items.filter(c=>c.status==='InProduction').length,'Awaiting QC':items.filter(c=>c.status==='ReadyForStock').length,'Unmapped manufacturing items':items.filter(c=>!c.finishedProductId).length,'Movements without KG snapshots':inv.finishedMovements.filter(m=>m.quantitySnapshot?.convertedKG==null).length}}/>
 {canViewQC(user?.role)&&<Stats title="Quality control" link="/qc" values={{'Inspections due today':q.inspections.filter(i=>i.date===date&&i.status==='Draft').length,'Pending QC subjects':new Set(q.inspections.filter(i=>subjectHeld(q,i.subject)).map(i=>JSON.stringify(i.subject))).size,'Failed inspections':q.inspections.filter(i=>i.status==='Failed').length,'Open corrective actions':q.nonConformances.filter(n=>n.status!=='Closed').length}}/>}
   </div>
 </div>;
}
