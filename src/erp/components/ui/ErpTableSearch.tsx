import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { matchesTableSearch } from '@erp/lib/tableSearch';
import { DateInput } from '../../../components/DateInput';

type SearchTarget = { table: HTMLTableElement; host: HTMLDivElement; id: number };

function SearchRows({ table }: { table: HTMLTableElement }) {
  const [query, setQuery] = useState('');
  const [column, setColumn] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [count, setCount] = useState(0);
  const headers = Array.from(table.tHead?.rows[0]?.cells ?? [], cell => cell.textContent?.trim() ?? '');
  const dateColumn = headers.findIndex(label => /\bdate\b/i.test(label));
  const filtering = Boolean(query.trim() || from || to);

  useEffect(() => {
    function filterRows() {
      let matches = 0;
      let parentMatches = false;
      for (const body of table.tBodies) {
        parentMatches = false;
        for (const row of body.rows) {
          // Full-width rows normally contain an empty state or details for the preceding row.
          const fullWidth = row.cells.length === 1 && row.cells[0].colSpan > 1;
          const cells = Array.from(row.cells, cell => cell.textContent?.trim() ?? '');
          const rawDate = cells[dateColumn] ?? '';
          const displayDate = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(rawDate);
          const date = displayDate ? `${displayDate[3]}-${displayDate[2]}-${displayDate[1]}` : /^\d{4}-\d{2}-\d{2}/.exec(rawDate)?.[0];
          const inRange = (!from && !to) || (!!date && (!from || date >= from) && (!to || date <= to));
          const matchesRow = fullWidth ? parentMatches : inRange && matchesTableSearch(query, column ? [cells[Number(column)]] : cells);
          row.toggleAttribute('data-table-search-hidden', filtering && !matchesRow);
          if (!fullWidth) {
            parentMatches = matchesRow;
            if (matchesRow) matches += 1;
          }
        }
      }
      setCount(matches);
    }
    filterRows();
    if (!filtering) return;
    const observer = new MutationObserver(filterRows);
    observer.observe(table, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      table.querySelectorAll('[data-table-search-hidden]').forEach(row => row.removeAttribute('data-table-search-hidden'));
    };
  }, [table, query, column, from, to, filtering, dateColumn]);

  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        <input type="search" aria-label="Search table" placeholder="Search table" className="rounded border px-3 py-2" value={query} onChange={event => setQuery(event.target.value)} />
        <select aria-label="Filter category" className="rounded border px-3 py-2" value={column} onChange={event => setColumn(event.target.value)}>
          <option value="">All columns</option>
          {headers.map((label, index) => label && <option key={index} value={index}>{label}</option>)}
        </select>
        {dateColumn >= 0 && <><label>From <DateInput value={from} onValueChange={setFrom} /></label><label>To <DateInput value={to} onValueChange={setTo} /></label></>}
      </div>
      {filtering && <p className="mt-1 text-sm text-gray-600" role="status">{count} matching {count === 1 ? 'row' : 'rows'}</p>}
    </>
  );
}

/** Adds column search to tables that render their complete list in the page. */
export function ErpTableSearch() {
  const [targets, setTargets] = useState<SearchTarget[]>([]);
  useEffect(() => {
    let nextId = 0;
    let frame = 0;
    const active = new Map<HTMLTableElement, SearchTarget>();
    function refresh() {
      const tables = Array.from(document.querySelectorAll<HTMLTableElement>('main table'))
        .filter(table => table.tHead && table.tBodies.length && !table.closest('table[data-custom-search], thead, td, form, [role="dialog"]'));
      const present = new Set(tables);
      let changed = false;
      for (const [table, target] of active) {
        if (present.has(table) && target.host.isConnected) continue;
        target.host.remove();
        active.delete(table);
        changed = true;
      }
      for (const table of tables) {
        if (active.has(table)) continue;
        const host = document.createElement('div');
        host.className = 'my-3 px-3 print:hidden';
        const parent = table.parentElement;
        const anchor = parent && /^(auto|scroll)$/.test(getComputedStyle(parent).overflowX) ? parent : table;
        anchor.before(host);
        active.set(table, { table, host, id: nextId++ });
        changed = true;
      }
      if (changed) setTargets([...active.values()]);
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refresh);
    }
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    refresh();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      active.forEach(({ host }) => host.remove());
    };
  }, []);

  return <>
    <style>{'tr[data-table-search-hidden] { display: none !important; }'}</style>
    {targets.map(({ table, host, id }) => createPortal(<SearchRows table={table} />, host, id))}
  </>;
}
