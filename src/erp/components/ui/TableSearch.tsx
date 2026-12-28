import { useState } from 'react';

export function TableSearch({ label, onSearch, columns, onColumnChange }: {
  label: string; onSearch: (query: string) => void; columns?: readonly string[]; onColumnChange?: (column: string) => void;
}) {
  const [draft, setDraft] = useState('');
  return (
    <form className="flex flex-wrap items-end gap-2 print:hidden" role="search" onSubmit={event => {
      event.preventDefault();
      onSearch(draft);
    }}>
      <label className="text-sm font-medium text-gray-700">
        {label}
        <input className="mt-1 block rounded border border-gray-300 px-3 py-2" type="search" value={draft}
          onChange={event => {
            setDraft(event.target.value);
            if (!event.target.value) onSearch('');
          }} />
      </label>
      {columns && <select aria-label="Filter category" className="rounded border border-gray-300 px-3 py-2" onChange={event => onColumnChange?.(event.target.value)}>
        <option value="">All columns</option>
        {columns.map(column => <option key={column}>{column}</option>)}
      </select>}
      <button className="rounded border border-gray-300 px-3 py-2 text-sm font-medium" type="submit">Search</button>
    </form>
  );
}
