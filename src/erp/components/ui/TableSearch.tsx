import type { ReactNode } from 'react';

export function TableSearch({ label, onSearch, filters }: {
  label: string; onSearch: (query: string) => void; filters?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-card border border-slate-200 bg-white p-3 print:hidden" role="search">
      <label className="min-w-0 flex-1 text-sm font-medium text-gray-700 sm:max-w-sm">
        {label}
        <input className="mt-1 block h-10 w-full rounded-md border border-slate-300 px-3" type="search"
          placeholder="Search" onChange={event => onSearch(event.target.value)} />
      </label>
      {filters}
    </div>
  );
}
