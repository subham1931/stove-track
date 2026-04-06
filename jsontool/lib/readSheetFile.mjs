import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';

const EXT = new Set(['.csv', '.xlsx', '.xls']);

export function readRowsFromFile(filePath, { sheetName } = {}) {
  const ext = path.extname(filePath).toLowerCase();
  if (!EXT.has(ext)) {
    throw new Error(`Unsupported extension ${ext} for ${filePath}. Use .csv, .xlsx, or .xls`);
  }
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const workbook = XLSX.readFile(filePath, { cellDates: false, raw: true });
  const name =
    sheetName != null && sheetName !== ''
      ? workbook.SheetNames.find((n) => n.trim() === sheetName.trim()) ??
        workbook.SheetNames.find((n) => n.toLowerCase().includes(sheetName.toLowerCase()))
      : workbook.SheetNames[0];

  if (!name) {
    throw new Error(
      sheetName
        ? `Sheet "${sheetName}" not found in ${filePath}. Available: ${workbook.SheetNames.join(', ')}`
        : `No sheets in ${filePath}`
    );
  }

  const worksheet = workbook.Sheets[name];
  const rawRows = XLSX.utils.sheet_to_json(worksheet, {
    defval: null,
    raw: true,
  });

  return rawRows;
}
