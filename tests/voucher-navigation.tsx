import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FinanceVoucherEntry } from '../src/erp/pages/FinanceVoucherEntry';
import { api } from '../src/erp/lib/api';
import '../src/erp/index.css';
import '../src/erp/workspace-theme.css';
import '../src/erp/pages/finance-gold.css';
import '../src/erp/pages/finance-prime.css';

// Local navigation fixture. No request can reach the accounting server.
api.defaults.adapter = async config => {
  if (config.method !== 'get') throw new Error('Posting is disabled in this fixture.');
  return { config, status: 200, statusText: 'OK', headers: {}, data: {
    company: 'Navigation test', currency: 'UGX', startDate: '2026-01-01',
    accounts: [
      { code: '1100', name: 'Cash', kind: 'asset', cash: true, balance: '0' },
      { code: '4100', name: 'Sales', kind: 'income', cash: false, balance: '0' },
      { code: '6100', name: 'Expenses', kind: 'expense', cash: false, balance: '0' },
    ],
    parties: [{ id: 1, name: 'Sample customer', kind: 'customer', balance: '0', country: 'UG' }],
    types: [], products: [], godowns: [], centres: [], openInvoices: [], openBills: [],
    originals: [], stockReferences: [], kinds: {},
  }};
};

function Fixture() {
  const [kind,setKind] = useState('invoice');
  return <main id="finance-workspace" className="finance-gold">
    <p>Local navigation test · Posting disabled</p>
    <FinanceVoucherEntry company={-1} kind={kind} onKindChange={setKind}
      onSaved={async()=>{}} onBusy={()=>{}} onMasters={()=>{}} onTypes={()=>{}}
      onRelated={()=>{}} onClose={()=>setKind('invoice')} canWrite parentBusy={false}/>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
