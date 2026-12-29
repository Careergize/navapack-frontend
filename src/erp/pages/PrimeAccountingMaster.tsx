import { advancePrimeField } from '@erp/lib/primeEntryNavigation';
import { useState, type FormEvent } from 'react';
import { SearchSelect } from '@erp/components/ui/SearchSelect';
import type { FinanceGroup } from './FinanceMasters';

type MasterFields = {
  behaves_like_subledger: boolean;
  net_debit_credit: boolean;
  used_for_calculation: boolean;
  purchase_allocation: string;
  ledger_type: string;
  maintain_bill_by_bill: boolean;
  default_credit_period_days: string;
  check_credit_days: boolean;
  mailing_name: string;
  mailing_address: string;
  state: string;
  country: string;
  pincode: string;
  provide_bank_details: boolean;
  bank_name: string;
  bank_branch: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_routing_code: string;
  gstin: string;
  tax_registration: string;
  opening_balance: string;
  opening_balance_side: 'Dr' | 'Cr';
};

const EMPTY_FIELDS: MasterFields = {
  behaves_like_subledger: false,
  net_debit_credit: false,
  used_for_calculation: false,
  purchase_allocation: 'not_applicable',
  ledger_type: 'not_applicable',
  maintain_bill_by_bill: true,
  default_credit_period_days: '0',
  check_credit_days: false,
  mailing_name: '',
  mailing_address: '',
  state: '',
  country: '',
  pincode: '',
  provide_bank_details: false,
  bank_name: '',
  bank_branch: '',
  bank_account_name: '',
  bank_account_number: '',
  bank_routing_code: '',
  gstin: '',
  tax_registration: '',
  opening_balance: '',
  opening_balance_side: 'Dr',
};

type ExistingMaster = Partial<Omit<MasterFields, 'opening_balance' | 'opening_balance_side'>> & {
  name: string; alias?: string; kind: string; group_id?: number | null;
  opening_balance?: string | number; code?: string; id?: number;
};

export function PrimeAccountingMaster({
  view, groups, busy, canConfigure, onSave, editing, error,
}: {
  view: string;
  groups: FinanceGroup[];
  busy: boolean;
  canConfigure: boolean;
  error?: string;
  editing?: { group?: FinanceGroup; ledger?: ExistingMaster; ledgerType?: 'account' | 'party' };
  onSave: (kind: string, payload: Record<string, unknown>) => Promise<boolean>;
}) {
  const original = editing?.group ?? editing?.ledger;
  const [name, setName] = useState(original?.name ?? '');
  const [alias, setAlias] = useState(original?.alias ?? '');
  const [under, setUnder] = useState(String(editing?.group?.parent_id ?? editing?.ledger?.group_id ?? ''));
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(false);
  const [kind, setKind] = useState(original?.kind ?? 'expense');
  const [fields, setFields] = useState<MasterFields>(() => {
    const raw = Number(editing?.ledger?.opening_balance ?? 0);
    return { ...EMPTY_FIELDS, ...original,
      purchase_allocation: original?.purchase_allocation ?? EMPTY_FIELDS.purchase_allocation,
      opening_balance: raw ? String(Math.abs(raw)) : '', opening_balance_side: raw < 0 ? 'Cr' : 'Dr',
    } as MasterFields;
  });
  const group = groups.find(g => String(g.id) === under);
  const isGroup = view === 'groups';
  const ancestry: string[] = [];
  let current = group;
  const seen = new Set<number>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    ancestry.push(current.name);
    current = groups.find(g => g.id === current?.parent_id);
  }
  const customer = ancestry.includes('Sundry Debtors') || editing?.ledgerType === 'party' && editing.ledger?.kind === 'customer';
  const supplier = ancestry.includes('Sundry Creditors') || editing?.ledgerType === 'party' && editing.ledger?.kind === 'supplier';
  const party = customer || supplier;
  const cash = ancestry.some(n => ['Cash-in-Hand', 'Bank Accounts', 'Bank OCC A/c', 'Bank OD A/c'].includes(n));
  const setField = <K extends keyof MasterFields>(key: K, value: MasterFields[K]) => setFields(old => ({ ...old, [key]: value }));
  const openingBalance = Number(fields.opening_balance || 0) * (fields.opening_balance_side === 'Cr' ? -1 : 1);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || (!canConfigure && !party)) return;
    const type = isGroup ? 'groups' : party ? 'parties' : 'accounts';
    const payload: Record<string, unknown> = isGroup
      ? {
          name, alias, kind: group?.kind ?? kind, parent: under ? Number(under) : null,
          behaves_like_subledger: fields.behaves_like_subledger,
          net_debit_credit: fields.net_debit_credit,
          used_for_calculation: fields.used_for_calculation,
          purchase_allocation: fields.purchase_allocation,
        }
      : {
          name, alias, group: under ? Number(under) : null,
          mailing_name: fields.mailing_name || name,
          mailing_address: fields.mailing_address,
          state: fields.state,
          country: fields.country,
          pincode: fields.pincode,
          provide_bank_details: fields.provide_bank_details,
          bank_name: fields.bank_name,
          bank_branch: fields.bank_branch,
          bank_account_name: fields.bank_account_name,
          bank_account_number: fields.bank_account_number,
          bank_routing_code: fields.bank_routing_code,
          maintain_bill_by_bill: fields.maintain_bill_by_bill,
          default_credit_period_days: Number(fields.default_credit_period_days || 0),
          check_credit_days: fields.check_credit_days,
          opening_balance: openingBalance.toFixed(2),
          ...(party
            ? { kind: customer ? 'customer' : 'supplier', gstin: fields.gstin, tax_registration: fields.tax_registration }
            : { code: `L-${crypto.randomUUID().replaceAll('-', '').slice(0, 20)}`, kind: group?.kind ?? kind, cash, ledger_type: fields.ledger_type, tax_registration: fields.tax_registration }),
        };
    const update = editing?.group ? {
      ...payload, group: editing.group.id, expectedName: editing.group.name,
      expectedAlias: editing.group.alias ?? '', expectedParent: editing.group.parent_id,
    } : editing?.ledger ? {
      ...Object.fromEntries(Object.entries(payload).filter(([key]) => !['code','kind','cash','gstin','tax_registration'].includes(key))),
      ...(editing.ledgerType === 'party' ? {gstin: fields.gstin, tax_registration: fields.tax_registration} : {tax_registration: fields.tax_registration}),
      ledgerType: editing.ledgerType, ledger: editing.ledgerType === 'party' ? editing.ledger.id : editing.ledger.code,
      expectedName: editing.ledger.name, expectedAlias: editing.ledger.alias ?? '', expectedGroup: editing.ledger.group_id ?? null,
    } : null;
    // Group updates retain the original classification and use the selected parent.
    const updatePayload = editing?.group && update ? { ...update, parent: under ? Number(under) : null } : update;
    if (await onSave(updatePayload ? editing?.group ? 'group-update' : 'ledger-update' : type, updatePayload ?? payload)) {
      setSaved(true);
      if (editing) return;
      setName('');
      setAlias('');
      setFields({ ...EMPTY_FIELDS });
    }
  };

  return <form className="prime-native-master" onSubmit={e => void save(e)} onKeyDown={e => {
    if (e.key === 'Enter' && !e.defaultPrevented && e.target instanceof HTMLElement && !e.target.matches('button')) {
      e.preventDefault();
      advancePrimeField(e.target);
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      e.currentTarget.requestSubmit();
    }
  }}>
    <fieldset disabled={busy}>
      <div className="prime-native-master-name">
        <label>Name<input autoFocus required maxLength={isGroup ? 150 : party ? 200 : 150} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>(alias)<input maxLength={150} value={alias} onChange={e => setAlias(e.target.value)} /></label>
      </div>
      <div className="prime-native-master-columns">
        <div className="prime-native-master-primary">
          <div className="prime-native-under">
            <span>Under</span>
            <SearchSelect label="Under group" panelMode="accounting" onAdvance={() => {
              if (document.activeElement instanceof HTMLElement) advancePrimeField(document.activeElement);
            }} value={group?.name ?? query} options={[{ id: '', name: 'Primary' }, ...groups.map(g => ({ id: String(g.id), name: g.name, detail: g.kind }))]} onChange={text => {
              setQuery(text);
              setUnder('');
            }} onSelect={option => {
              setUnder(option.id);
              setQuery(option.id ? '' : 'Primary');
            }} />
          </div>
          {!under && <label>Nature of group<select value={kind} onChange={e => setKind(e.target.value)}>{['asset', 'liability', 'equity', 'income', 'expense'].map(k => <option key={k} value={k}>{k}</option>)}</select></label>}
          {group?.parent_id && <p className="prime-under-parent">({groups.find(g => g.id === group.parent_id)?.name})</p>}
          {isGroup ? <section className="prime-native-master-options" aria-label="Group behaviour">
            {([['behaves_like_subledger','Group behaves like a sub-ledger'],['net_debit_credit','Net debit/credit balances for reporting'],['used_for_calculation','Used for calculation (taxes, discounts)']] as const).map(([key,label])=><label className="prime-check-row" key={key}><span>{label}</span><select value={fields[key]?'Yes':'No'} onChange={e=>setField(key,e.target.value==='Yes')}><option>No</option><option>Yes</option></select></label>)}
            <label>Purchase invoice allocation<select value={fields.purchase_allocation} onChange={e => setField('purchase_allocation', e.target.value)}><option value="not_applicable">Not Applicable</option><option value="by_value">By Value</option><option value="by_quantity">By Quantity</option></select></label>
          </section> : <>
            {!party && <label>Type of ledger<select value={fields.ledger_type} onChange={e => setField('ledger_type', e.target.value)}><option value="not_applicable">Not Applicable</option><option value="invoice_rounding">Invoice Rounding</option></select></label>}
            {party && <section className="prime-native-master-options" aria-label="Bill details">
              <label className="prime-check-row"><span>Maintain balances bill-by-bill</span><input type="checkbox" checked={fields.maintain_bill_by_bill} onChange={e => setField('maintain_bill_by_bill', e.target.checked)} /></label>
              <label>Default credit period (days)<input type="number" min="0" max="3650" value={fields.default_credit_period_days} onChange={e => setField('default_credit_period_days', e.target.value)} /></label>
              <label className="prime-check-row"><span>Check for credit days during voucher entry</span><input type="checkbox" checked={fields.check_credit_days} onChange={e => setField('check_credit_days', e.target.checked)} /></label>
            </section>}
            {!canConfigure && !party && <p role="note">Select a customer or supplier group. An administrator creates general ledgers.</p>}
          </>}
        </div>
        {!isGroup && <div className="prime-native-ledger-details">
          <h3>Mailing Details</h3>
          <label>Name<input maxLength={200} value={fields.mailing_name || name} onChange={e => setField('mailing_name', e.target.value)} /></label>
          <label>Address<textarea rows={3} maxLength={4000} value={fields.mailing_address} onChange={e => setField('mailing_address', e.target.value)} /></label>
          <div className="prime-native-detail-grid"><label>State / Region<input maxLength={120} value={fields.state} onChange={e => setField('state', e.target.value)} /></label><label>Country<input maxLength={120} value={fields.country} onChange={e => setField('country', e.target.value)} /></label><label>Postal code<input maxLength={30} value={fields.pincode} onChange={e => setField('pincode', e.target.value)} /></label></div>
          <h3>Banking Details</h3>
          <label className="prime-check-row"><span>Provide bank details</span><input type="checkbox" checked={fields.provide_bank_details} onChange={e => setField('provide_bank_details', e.target.checked)} /></label>
          {fields.provide_bank_details && <div className="prime-native-detail-grid"><label>Bank name<input maxLength={150} value={fields.bank_name} onChange={e => setField('bank_name', e.target.value)} /></label><label>Branch<input maxLength={150} value={fields.bank_branch} onChange={e => setField('bank_branch', e.target.value)} /></label><label>Account name<input maxLength={200} value={fields.bank_account_name} onChange={e => setField('bank_account_name', e.target.value)} /></label><label>Account number<input maxLength={80} value={fields.bank_account_number} onChange={e => setField('bank_account_number', e.target.value)} /></label><label>Routing / SWIFT code<input maxLength={80} value={fields.bank_routing_code} onChange={e => setField('bank_routing_code', e.target.value)} /></label></div>}
          <h3>Tax Registration Details</h3>
          {party && <label>GSTIN<input maxLength={15} value={fields.gstin} onChange={e => setField('gstin', e.target.value)} /></label>}
          <label>{party ? 'TIN / Tax registration' : 'PAN / TIN / Tax registration'}<input maxLength={50} value={fields.tax_registration} onChange={e => setField('tax_registration', e.target.value)} /></label>
        </div>}
      </div>
      {!isGroup&&<section className="prime-master-opening" aria-label="Opening balance">
        <label>Opening balance<div className="prime-opening-balance"><input aria-label="Opening balance amount" type="number" step="0.01" value={fields.opening_balance} onChange={e => setField('opening_balance', e.target.value)} /><select aria-label="Opening balance side" value={fields.opening_balance_side} onChange={e => setField('opening_balance_side', e.target.value as 'Dr' | 'Cr')}><option>Dr</option><option>Cr</option></select></div></label>
      </section>}
      <footer><button type="submit" disabled={busy || (!canConfigure && (isGroup || !party))}>A: Accept</button>
        {error&&<span role="alert">{error}</span>}{saved&&!error&&<span role="status">Master saved.</span>}
      </footer>
    </fieldset>
  </form>;
}
