import { useState } from 'react';

export function TableSearch({ label, onSearch }: { label: string; onSearch: (query: string) => void }) {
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
      <button className="rounded border border-gray-300 px-3 py-2 text-sm font-medium" type="submit">Search</button>
    </form>
  );
}
