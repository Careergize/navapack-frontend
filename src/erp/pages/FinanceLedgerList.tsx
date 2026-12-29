import { Fragment, useEffect, useState } from 'react';
import { Card } from '@erp/components/ui/Card';

export type FinanceLedgerRow = {
  key: string; code: string; name: string; type: string; group: string;
  groupId: number | null; linked: boolean; openingBalance: string;
};
export type FinanceLedgerGroup = { id: number; name: string; parent_id: number | null };

export function FinanceLedgerList({ rows, groups, filter, onFilter, canConfigure, busy, onEdit }: {
  rows: FinanceLedgerRow[]; groups: FinanceLedgerGroup[]; filter: string;
  onFilter: (value: string) => void; canConfigure: boolean; busy: boolean;
  onEdit: (key: string) => void; onDelete: (key: string) => void;
}) {
  const [groupView, setGroupView] = useState(false);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'F5') {
        event.preventDefault();
        setGroupView(value => !value);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);
  const visible = rows
    .filter(row => `${row.code} ${row.name} ${row.group}`.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const groupName = (id: number | null) => id === null ? 'Primary' : groups.find(g => g.id === id)?.name ?? 'Ungrouped';
  const opening = (raw: string) => {
    const amount = Number(raw || 0);
    if (!amount) return '';
    return `${Math.abs(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${amount < 0 ? 'Cr' : 'Dr'}`;
  };
  const openLedger = (row: FinanceLedgerRow) => {
    if (!canConfigure || busy) return;
    onEdit(row.key);
  };
  const rowEvents = (row: FinanceLedgerRow) => ({
    tabIndex: canConfigure ? 0 : undefined,
    onDoubleClick: () => openLedger(row),
    onKeyDown: (event: React.KeyboardEvent<HTMLTableRowElement>) => {
      if (event.key === 'Enter') openLedger(row);
    },
    className: canConfigure ? 'cursor-default focus:bg-sky-50' : undefined,
  });

  return <Card>
    <div className="finance-filter-row mb-3">
      <div><h3 className="font-semibold">List of Ledgers</h3></div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs">Search<input placeholder="Name or code" value={filter} onChange={event => onFilter(event.target.value)} /></label>
        <button type="button" className="finance-secondary" onClick={() => setGroupView(value => !value)}>{groupView ? 'F5: Ledger View' : 'F5: Group View'}</button>
      </div>
    </div>
    <div className="finance-table-scroll"><table className="finance-table">
      <thead>{groupView
        ? <tr><th>Group / Ledger</th><th>Opening Balance</th></tr>
        : <tr><th>Sl. No.</th><th className="normal-case">Name of Ledger</th><th>Under</th><th>Opening Balance</th></tr>}
      </thead>
      <tbody>{groupView ? <>
        {groups.slice().sort((a, b) => a.name.localeCompare(b.name)).map(group => {
          const children = visible.filter(row => row.groupId === group.id);
          return <Fragment key={`group-${group.id}`}>
            <tr className="bg-slate-50 font-semibold"><td colSpan={2}>{group.name}<span className="ml-2 text-xs font-normal text-slate-500">{children.length} ledger{children.length === 1 ? '' : 's'}</span></td></tr>
            {children.map(row => <tr key={row.key} {...rowEvents(row)}><td className="pl-7">{row.name}</td><td className="text-right tabular-nums">{opening(row.openingBalance)}</td></tr>)}
          </Fragment>;
        })}
        {visible.filter(row => row.groupId === null).length > 0 && <>
          <tr className="bg-slate-50 font-semibold"><td colSpan={2}>Primary / Ungrouped<span className="ml-2 text-xs font-normal text-slate-500">{visible.filter(row => row.groupId === null).length} ledgers</span></td></tr>
          {visible.filter(row => row.groupId === null).map(row => <tr key={row.key} {...rowEvents(row)}><td className="pl-7">{row.name}</td><td className="text-right tabular-nums">{opening(row.openingBalance)}</td></tr>)}
        </>}
      </> : visible.map((row, index) => <tr key={row.key} {...rowEvents(row)}>
        <td>{index + 1}</td><td>{row.name}</td><td>{groupName(row.groupId)}</td>
        <td className="text-right tabular-nums">{opening(row.openingBalance)}</td>
      </tr>)}</tbody>
    </table>{!visible.length && <p className="p-5 text-sm text-gray-500">No ledgers match this search.</p>}</div>
    <p className="mt-2 text-xs text-slate-500">{visible.length} ledger{visible.length === 1 ? '' : 's'} · Enter: Alter · opening balances show Dr / Cr</p>
  </Card>;
}
