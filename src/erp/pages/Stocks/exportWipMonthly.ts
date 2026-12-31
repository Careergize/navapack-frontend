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
    const hasCosting = !!snapshot.costSummary?.length;
    const header = sheet.addRow(['Category', 'Quantity', `COP / ${snapshot.unit}`, 'Total COP',
      ...(hasCosting ? ['Selling price', 'VAT %', 'After VAT', 'LED %', 'After LED', 'Margin %',
        'Margin price', 'Less B/M OH', 'Printing', 'Extruder', 'COP-WIP', 'Total WIP'] : [])]);
    categories.forEach((category, i) => {
      const row = sheet.rowCount + 1;
      const column = sheet.getColumn(i + 3).letter;
      const summary = snapshot.summary.find(s => s.category === category);
      const entry = sheet.addRow([category, { formula: `${column}${totalRow}`, result: Number(summary?.quantity ?? 0) },
        snapshot.rates[category] === null ? null : Number(snapshot.rates[category]),
        { formula: `B${row}*C${row}`, result: Number(summary?.total ?? 0) }]);
      if (hasCosting) {
        const inputs = snapshot.costing?.[category];
        const calculated = snapshot.costSummary?.find(c => c.category === category);
        if (inputs && calculated) {
          const input = (key: keyof typeof inputs) => inputs[key] == null ? 0 : Number(inputs[key]);
          const formula = (expression: string, result: string) => ({ formula: expression, result: Number(result) });
          [input('sellingPrice'), input('vatPercent'), formula(`E${row}/(1+F${row}/100)`, calculated.afterVat),
            input('ledPercent'), formula(`G${row}/(1+H${row}/100)`, calculated.afterLed),
            input('marginPercent'), formula(`I${row}/(1+J${row}/100)`, calculated.marginPrice),
            input('lessBMOH'), input('printing'), input('extruder'),
            formula(`K${row}+N${row}-L${row}-M${row}`, calculated.copWip),
            formula(`O${row}*B${row}`, calculated.total)].forEach((v, index) => { entry.getCell(index + 5).value = v; });
        }
      }
    });
    const last = sheet.rowCount;
    const grand = sheet.addRow(['Total', { formula: `SUM(B${header.number + 1}:B${last})`, result: Number(snapshot.totalQuantity) },
      null, { formula: `SUM(D${header.number + 1}:D${last})`, result: Number(snapshot.totalValue) }]);
    if (hasCosting) grand.getCell(16).value = { formula: `SUM(P${header.number + 1}:P${last})`,
      result: (snapshot.costSummary ?? []).reduce((n, c) => n + Number(c.total), 0) };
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
