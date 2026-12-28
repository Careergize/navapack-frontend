export function matchesTableSearch(query: string, fields: readonly unknown[]) {
  const search = query.trim().toLocaleLowerCase();
  if (!search) return true;
  const text = fields.flat(Infinity).filter(value => value != null).join(' ').toLocaleLowerCase();
  return search.split(/\s+/).every(term => text.includes(term))
    || text.replace(/\s+/g, '').includes(search.replace(/\s+/g, ''));
}
