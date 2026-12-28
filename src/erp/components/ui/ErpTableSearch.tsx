import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { matchesTableSearch } from '@erp/lib/tableSearch';
import { TableSearch } from './TableSearch';

type SearchTarget = { table: HTMLTableElement; host: HTMLDivElement; id: number };

function SearchRows({ table }: { table: HTMLTableElement }) {
  const [query, setQuery] = useState('');
  const [count, setCount] = useState(0);

  useEffect(() => {
    function filterRows() {
      let matches = 0;
      let parentMatches = false;
      for (const body of table.tBodies) {
        parentMatches = false;
        for (const row of body.rows) {
          // Full-width rows normally contain an empty state or details for the preceding row.
          const fullWidth = row.cells.length === 1 && row.cells[0].colSpan > 1;
          const matchesRow = fullWidth ? parentMatches : matchesTableSearch(query, Array.from(row.cells, cell => cell.innerText));
          row.toggleAttribute('data-table-search-hidden', Boolean(query.trim()) && !matchesRow);
          if (!fullWidth) {
            parentMatches = matchesRow;
            if (matchesRow) matches += 1;
          }
        }
      }
      setCount(matches);
    }
    filterRows();
    if (!query.trim()) return;
    const observer = new MutationObserver(filterRows);
    observer.observe(table, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      table.querySelectorAll('[data-table-search-hidden]').forEach(row => row.removeAttribute('data-table-search-hidden'));
    };
  }, [table, query]);

  return (
    <>
      <TableSearch label="Search table columns" onSearch={setQuery} />
      {query.trim() && <p className="mt-1 text-sm text-gray-600" role="status">{count} matching {count === 1 ? 'row' : 'rows'}</p>}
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
        const anchor = parent && parent.children.length === 1 && /^(auto|scroll)$/.test(getComputedStyle(parent).overflowX) ? parent : table;
        anchor.after(host);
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
