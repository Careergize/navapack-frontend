import type { WipSnapshot } from './wipMonthly';

export async function downloadWipMonth(month: string, snapshots: WipSnapshot[]) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  for (const snapshot of snapshots.filter(s => s.month === month)) {
    const sheet = workbook.addWorksheet(snapshot.group === 'Virgin' ? 'Virgin' : 'RP');
    const categories = Object.keys(snapshot.rates);
    sheet.addRow(['Work in Progress', snapshot.group]);
    sheet.addRow(['As of', snapshot.asOf, 'Unit', snapshot.unit]);
    sheet.addRow([]);
    sheet.addRow(['Size', 'Customer', ...categories]);
    for (const row of snapshot.details) {
      sheet.addRow([row.size, row.customer, ...categories.map(c =>
        row.quantities[c] === undefined || row.quantities[c] === '' ? null : Number(row.quantities[c]))]);
    }
    const totalRow = sheet.rowCount + 1;
    const totals = sheet.addRow(['Total quantity', '']);
    categories.forEach((category, i) => {
      const column = sheet.getColumn(i + 3).letter;
      const qty = snapshot.summary.find(s => s.category === category)?.quantity ?? '0';
      totals.getCell(i + 3).value = { formula: `SUM(${column}5:${column}${totalRow - 1})`, result: Number(qty) };
    });
    sheet.addRow([]);
    const header = sheet.addRow(['Category', 'Quantity', `COP / ${snapshot.unit}`, 'Total COP']);
    categories.forEach((category, i) => {
      const row = sheet.rowCount + 1;
      const column = sheet.getColumn(i + 3).letter;
      const summary = snapshot.summary.find(s => s.category === category);
      sheet.addRow([category, { formula: `${column}${totalRow}`, result: Number(summary?.quantity ?? 0) },
        snapshot.rates[category] === null ? null : Number(snapshot.rates[category]),
        { formula: `B${row}*C${row}`, result: Number(summary?.total ?? 0) }]);
    });
    const last = sheet.rowCount;
    sheet.addRow(['Total', { formula: `SUM(B${header.number + 1}:B${last})`, result: Number(snapshot.totalQuantity) },
      null, { formula: `SUM(D${header.number + 1}:D${last})`, result: Number(snapshot.totalValue) }]);
    for (const row of [sheet.getRow(1), sheet.getRow(4), totals, header, sheet.getRow(sheet.rowCount)]) {
      row.font = { bold: true };
    }
    sheet.columns.forEach((column, i) => { column.width = i < 2 ? 22 : 20; });
    sheet.views = [{ state: 'frozen', ySplit: 4 }];
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `WIP-${month}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
