const multer = require('multer');
const XLSX = require('xlsx');

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

function createSpreadsheetUpload() {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMPORT_BYTES },
  });
}

function normalizeHeader(key) {
  return String(key || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
}

/**
 * Picks the first non-empty matching value across column aliases (case/space/underscore insensitive).
 */
function pickField(row, aliases) {
  if (!row || typeof row !== 'object') return '';
  const map = new Map();
  for (const [k, v] of Object.entries(row)) {
    map.set(normalizeHeader(k), v);
  }
  for (const alias of aliases) {
    const val = map.get(normalizeHeader(alias));
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return '';
}

/**
 * Parses uploaded .xlsx / .xls / .csv buffer into normalized row objects from the first sheet.
 */
function readSpreadsheetRows(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const sheet = wb.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, { defval: '' });
}

/**
 * Builds an .xlsx Buffer from an array of row objects (or multiple named sheets).
 */
function workbookBuffer(sheets) {
  const wb = XLSX.utils.book_new();
  const list = Array.isArray(sheets) && sheets[0]?.rows ? sheets : [{ name: 'Data', rows: sheets }];
  for (const s of list) {
    const ws = XLSX.utils.json_to_sheet(s.rows.length ? s.rows : [{}]);
    XLSX.utils.book_append_sheet(wb, ws, String(s.name || 'Sheet1').slice(0, 31));
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function sendWorkbook(res, filename, sheets) {
  const buf = workbookBuffer(sheets);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}

/**
 * Converts Excel Date, serial number, YYYY-MM-DD, or DD/MM/YYYY strings to YYYY-MM-DD.
 */
function normalizeDateValue(value, fallback = '2009-01-01') {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = Math.round((value - 25569) * 86400 * 1000);
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return fallback;
}

module.exports = {
  createSpreadsheetUpload,
  normalizeHeader,
  pickField,
  readSpreadsheetRows,
  workbookBuffer,
  sendWorkbook,
  normalizeDateValue,
};
