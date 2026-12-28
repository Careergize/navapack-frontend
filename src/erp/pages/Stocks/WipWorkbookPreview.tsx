import { useState } from 'react';
import type { Cell } from 'exceljs';

type Preview = { sheet: string; group: string; rows: number; missingFormulaValues: number; total: number };

function value(cell: Cell) {
  const entry = cell.value;
  if (typeof entry === 'object' && entry && 'result' in entry) return entry.result;
  return entry;
}

export function WipWorkbookPreview() {
  const [preview, setPreview] = useState<Preview[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function inspect(file: File) {
    setPreview([]);
    setError('');
    if (file.size > 5 * 1024 * 1024) { setError('Select an XLSX file under 5 MB.'); return; }
    setBusy(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(await file.arrayBuffer());
      const result: Preview[] = [];
      for (const sheet of book.worksheets) {
        if (!/^(Virgin|RP)\s/i.test(sheet.name)) continue;
        const header = Array.from({ length: 8 }, (_, index) => index + 1)
          .find(index => sheet.getCell(index, 1).text.trim().toLowerCase() === 'size'
            && sheet.getCell(index, 2).text.trim().toLowerCase() === 'customer');
        if (!header) continue;
        const columns: number[] = [];
        for (let column = 3; column <= 16; column++) {
          if (!/^(LD|HD|PP)(?:\s*$|\s*[-–])/i.test(sheet.getCell(header, column).text.trim())) break;
          columns.push(column);
        }
        if (!columns.length) continue;
        let rows = 0;
        let missingFormulaValues = 0;
        let total = 0;
        for (let index = header + 1; index <= Math.min(sheet.rowCount, 1000); index++) {
          const cells = columns.map(column => sheet.getCell(index, column));
          if (cells.some(cell => /^=?\s*\+?SUM\(/i.test(cell.formula ?? ''))) break;
          if (!sheet.getCell(index, 1).text.trim() && !sheet.getCell(index, 2).text.trim()) continue;
          let hasQuantity = false;
          for (const cell of cells) {
            const amount = value(cell);
            if (typeof amount === 'number' && Number.isFinite(amount)) {
              hasQuantity = true;
              total += amount;
            } else if (cell.formula) {
              missingFormulaValues++;
              hasQuantity = true;
            }
          }
          if (hasQuantity) rows++;
        }
        result.push({ sheet: sheet.name, group: /^Virgin/i.test(sheet.name) ? 'Virgin' : 'Reprocessed',
          rows, missingFormulaValues, total });
      }
      if (!result.length) setError('No Virgin or Reprocessed WIP sheets with Size and Customer columns were found.');
      setPreview(result);
    } catch {
      setError('Unable to read the workbook. Select a valid XLSX file.');
    } finally {
      setBusy(false);
    }
  }

  return <details className="rounded border bg-white p-3">
    <summary className="cursor-pointer font-medium">Review WIP workbook</summary>
    <p className="my-2 text-sm text-gray-600">Preview each dated snapshot separately before deciding which quantities to open in ERP.</p>
    <label className="text-sm">WIP workbook <input type="file" accept=".xlsx" disabled={busy} onChange={event => {
      const file = event.target.files?.[0];
      if (file) void inspect(file);
    }} /></label>
    {busy && <p role="status">Reading workbook…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {preview.length > 0 && <div className="overflow-x-auto"><table data-custom-search className="mt-3 w-full text-left text-sm">
      <thead><tr>{['Sheet', 'Material group', 'Detail rows', 'Readable quantity', 'Formula cells without saved values'].map(label =>
        <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
      <tbody>{preview.map(row => <tr key={row.sheet} className="border-t">
        {[row.sheet, row.group, row.rows, row.total.toLocaleString('en-IN', {maximumFractionDigits: 3}), row.missingFormulaValues]
          .map((cell, index) => <td key={index} className="p-2">{cell}</td>)}</tr>)}</tbody>
    </table></div>}
  </details>;
}

