export function formatDisplayDate(value: string | null | undefined): string {
  if (!value) return '';
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})(?=$|[T ])/,
    '$3/$2/$1').replace(/^(\d{2}\/\d{2}\/\d{4})T/, '$1 ');
}

export function formatDisplayDateTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return formatDisplayDate(value);
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(date);
}

export function parseDisplayDate(value: string, withTime: boolean): string | null {
  if (value === '') return '';
  const pattern = withTime
    ? /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/
    : /^(\d{2})\/(\d{2})\/(\d{4})$/;
  const match = pattern.exec(value.trim());
  if (!match) return null;
  const [, day, month, year, hour, minute] = match;
  const iso = `${year}-${month}-${day}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (year === '0000' || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  if (!withTime) return iso;
  return Number(hour) < 24 && Number(minute) < 60 ? `${iso}T${hour}:${minute}` : null;
}
