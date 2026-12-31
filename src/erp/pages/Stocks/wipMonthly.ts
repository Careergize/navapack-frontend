import type { Worksheet, Cell } from 'exceljs';

export type WipGroup = 'Virgin' | 'Reprocessed';
export type WipDetail = { size: string; customer: string; quantities: Record<string, string> };
export type WipDraft = {
  asOf: string; group: WipGroup; unit: string; version: number;
  details: WipDetail[]; rates: Record<string, string | null>;
};
export type WipSnapshot = WipDraft & {
  id: number; month: string; totalQuantity: string; totalValue: string;
  summary: { category: string; quantity: string; cop: string | null; total: string | null }[];
};

export const virginCategories = [
  'Clear Plain / LD', 'Clear Plain / HD', 'Clear Plain / PP',
  'Color Plain / LD', 'Color Plain / HD',
  'Clear Printed / LD', 'Clear Printed / HD', 'Clear Printed / PP',
  'Color Printed / LD', 'Color Printed / HD',
];
export const rpCategories = ['HD-Black', 'HD-White', 'HD-Blue', 'HD-Green', 'HD-Brown', 'LD-Black', 'LD-Clear'];
export const blankDetail = (): WipDetail => ({ size: '', customer: '', quantities: {} });
export const blankRates = (group: WipGroup) => Object.fromEntries(
  (group === 'Virgin' ? virginCategories : rpCategories).map(key => [key, null]));

function decimalText(value: number): string {
  if (Math.abs(value - Number(value.toFixed(6))) > 0.00000001) {
    throw new Error('A quantity or COP has more than six decimal places.');
  }
  return value.toFixed(6).replace(/\.?0+$/, '') || '0';
}
function numeric(cell: Cell): string {
  const value = cell.value;
  if (value == null || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return decimalText(value);
  if (typeof value === 'object' && ('formula' in value || 'sharedFormula' in value)) {
    const result = value.result;
    if (typeof result === 'number' && Number.isFinite(result) && result >= 0) return decimalText(result);
    throw new Error(`Missing or invalid saved formula value in ${cell.address}. Recalculate and save the workbook in Excel first.`);
  }
  throw new Error(`Invalid quantity or COP in ${cell.address}.`);
}
const rpName = (value: string) => {
  const [grade, ...color] = value.trim().split(/\s*-\s*/);
  const title = color.join('-').trim().toLowerCase();
  return title ? `${grade.toUpperCase()}-${title[0].toUpperCase()}${title.slice(1)}` : value.trim();
};
const virginName = (item: string, grade: string) =>
  `${item.trim().replace(/\s+/g, ' ').replace(/\b\w/g, c => c.toUpperCase())} / ${grade.trim().toUpperCase()}`;
const cellText = (cell: Cell) => {
  // Some supplied sheets have merged cells whose master is empty.
  try { return cell.text.trim(); } catch { return ''; }
};

export function sheetInfo(sheet: Worksheet) {
  const match = /^(Virgin|RP)\s+(\d{2})-(\d{2})-(\d{2}|\d{4})$/i.exec(sheet.name.trim());
  if (!match) return null;
  const year = match[4].length === 2 ? `20${match[4]}` : match[4];
  const asOf = `${year}-${match[3]}-${match[2]}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || Number.isNaN(Date.parse(asOf))) return null;
  return { asOf, group: (match[1].toLowerCase() === 'virgin' ? 'Virgin' : 'Reprocessed') as WipGroup };
}

export function readWipSheet(sheet: Worksheet): WipDraft & { warnings: string[] } {
  const info = sheetInfo(sheet);
  if (!info) throw new Error('The sheet name must include Virgin or RP and a date.');
  let header = 0;
  for (let r = 1; r <= 8; r++) {
    if (cellText(sheet.getCell(r, 1)).toLowerCase() === 'size' &&
      cellText(sheet.getCell(r, 2)).toLowerCase() === 'customer') { header = r; break; }
  }
  if (!header) throw new Error('Size and Customer headers were not found.');
  const columns: string[] = [];
  for (let col = 3; col <= 13; col++) {
    const grade = cellText(sheet.getCell(header, col));
    if (!grade) break;
    if (info.group === 'Reprocessed') columns.push(rpName(grade));
    else {
      const groups = col > 12 || cellText(sheet.getCell(header, 13))
        ? ['Clear Plain', 'Clear Plain', 'Clear Plain', 'Clear Plain', 'Color Plain', 'Color Plain', 'Clear Printed', 'Clear Printed', 'Clear Printed', 'Color Printed', 'Color Printed']
        : ['Clear Plain', 'Clear Plain', 'Clear Plain', 'Color Plain', 'Color Plain', 'Clear Printed', 'Clear Printed', 'Clear Printed', 'Color Printed', 'Color Printed'];
      columns.push(virginName(groups[col - 3] ?? 'Unknown', grade));
    }
  }
  if (!columns.length || new Set(columns).size !== columns.length) {
    // Preserve the additional PP column found in some Virgin sheets.
    const seen = new Set<string>();
    for (let i = 0; i < columns.length; i++) {
      if (seen.has(columns[i])) columns[i] += ' (2)';
      seen.add(columns[i]);
    }
  }
  if (!columns.length) throw new Error('No WIP quantity columns were found.');
  const rates: Record<string, string | null> = Object.fromEntries(columns.map(key => [key, null]));
  const details: WipDetail[] = [];
  const warnings: string[] = [];
  for (let row = header + 1; row <= Math.min(sheet.rowCount, 1000); row++) {
    if (columns.some((_, i) => /^\s*\+?SUM\(/i.test(sheet.getCell(row, i + 3).formula ?? ''))) break;
    const quantities: Record<string, string> = {};
    columns.forEach((key, i) => {
      const value = numeric(sheet.getCell(row, i + 3));
      if (value !== '') quantities[key] = value;
    });
    const size = cellText(sheet.getCell(row, 1)), customer = cellText(sheet.getCell(row, 2));
    if (size || customer || Object.keys(quantities).length) details.push({ size, customer, quantities });
  }
  let summaryRow = 0, itemCol = 0;
  for (let r = 1; r <= Math.min(sheet.rowCount, 100); r++) {
    for (let c = 14; c <= Math.min(sheet.columnCount, 26); c++) {
      if (cellText(sheet.getCell(r, c)).toLowerCase() === 'item' &&
        (cellText(sheet.getCell(r, c + 1)).toLowerCase() === 'qty' ||
         cellText(sheet.getCell(r, c + 2)).toLowerCase() === 'qty')) { summaryRow = r; itemCol = c; break; }
    }
    if (summaryRow) break;
  }
  if (summaryRow) {
    let item = '';
    for (let r = summaryRow + 1; r <= Math.min(summaryRow + 15, sheet.rowCount); r++) {
      const label = cellText(sheet.getCell(r, itemCol));
      if (label && label.toUpperCase() !== 'TOTAL') item = label;
      const grade = info.group === 'Virgin' ? cellText(sheet.getCell(r, itemCol + 1)) : '';
      const qtyCell = sheet.getCell(r, itemCol + (info.group === 'Virgin' ? 2 : 1));
      const reference = /^\+?\$?([C-M])\$?\d+$/i.exec(qtyCell.formula ?? '');
      const index = reference ? reference[1].toUpperCase().charCodeAt(0) - 67 : -1;
      const key = (index >= 0 ? columns[index] : undefined) ??
        (info.group === 'Virgin' ? virginName(item, grade) : rpName(label));
      if (key in rates) {
        const cop = numeric(sheet.getCell(r, itemCol + (info.group === 'Virgin' ? 3 : 2)));
        if (cop) rates[key] = cop;
        try {
          const sourceQty = numeric(qtyCell);
          const calculated = details.reduce((sum, row) => sum + Number(row.quantities[key] || 0), 0);
          if (sourceQty !== '' && Math.abs(Number(sourceQty) - calculated) > 0.000001)
            warnings.push(`${key}: worksheet summary ${sourceQty} differs from detail total ${decimalText(calculated)}. Detail total will be used.`);
        } catch { warnings.push(`${key}: worksheet summary could not be checked.`); }
      }
    }
  }
  if (!details.length) throw new Error('No WIP detail rows were found.');
  return { ...info, unit: 'kg', version: 0, details, rates, warnings };
}
