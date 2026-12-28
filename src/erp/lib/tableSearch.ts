function normalizeSearchText(value: unknown) {
  return String(value).normalize('NFKC').toLocaleLowerCase().trim()
    .replace(/(\d),(?=\d)/g, '$1');
}

export function matchesTableSearch(query: string, fields: readonly unknown[]) {
  const search = normalizeSearchText(query);
  if (!search) return true;
  const values = fields.flat(Infinity).filter(value => value != null).map(normalizeSearchText);
  const compactSearch = search.replace(/\s+/g, '');
  return values.some(value => value.replace(/\s+/g, '').includes(compactSearch));
}
