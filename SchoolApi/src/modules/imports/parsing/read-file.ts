import { extname } from 'node:path';
import ExcelJS from 'exceljs';
import { AppError } from '../../../core/common/errors/app-error';
import { ErrorCode } from '../../../core/common/errors/error-code.enum';
import { invalid } from '../../../core/common/errors/errors';
import { MAX_ROWS } from '../validation/sheet';
import { decodeCsv, parseCsv } from './csv';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export type ImportFormat = 'xlsx' | 'csv';

export const IMPORT_MIME: Record<ImportFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
};

export interface ImportUpload {
  originalname: string;
  size: number;
  buffer: Buffer;
}

const ZIP = [0x50, 0x4b, 0x03, 0x04];

/**
 * Zip-bomb guard (audit S17): the 5 MB limit is on compressed bytes, and
 * ExcelJS inflates the whole workbook before the row cap applies. A 5000-row
 * sheet is a few MB of XML, so these caps leave ample room.
 */
export const MAX_XLSX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
export const MAX_XLSX_ENTRIES = 200;

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_MIN = 22;
const ZIP64_MARK = 0xffffffff;

/**
 * Reads the zip central directory (no inflation) and refuses archives whose
 * declared uncompressed size or entry count is too large, ZIP64 archives and
 * malformed directories.
 */
export function assertXlsxBounds(buffer: Buffer): void {
  const tooLarge = () =>
    new AppError(
      ErrorCode.PAYLOAD_TOO_LARGE,
      'The spreadsheet is too large when unpacked',
    );
  const unreadable = () => invalid('The spreadsheet could not be read');
  // End of central directory: last 22 bytes + up to a 64 KB comment.
  let eocd = -1;
  const stop = Math.max(0, buffer.length - EOCD_MIN - 0xffff);
  for (let i = buffer.length - EOCD_MIN; i >= stop; i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw unreadable();
  const entries = buffer.readUInt16LE(eocd + 10);
  const dirSize = buffer.readUInt32LE(eocd + 12);
  const dirOffset = buffer.readUInt32LE(eocd + 16);
  if (entries === 0xffff || dirOffset === ZIP64_MARK) throw tooLarge();
  if (entries > MAX_XLSX_ENTRIES) throw tooLarge();
  if (dirOffset + dirSize > eocd) throw unreadable();
  let total = 0;
  let at = dirOffset;
  for (let n = 0; n < entries; n++) {
    if (at + 46 > eocd || buffer.readUInt32LE(at) !== CENTRAL_SIGNATURE)
      throw unreadable();
    const size = buffer.readUInt32LE(at + 24);
    if (size === ZIP64_MARK) throw tooLarge();
    total += size;
    if (total > MAX_XLSX_UNCOMPRESSED_BYTES) throw tooLarge();
    at +=
      46 +
      buffer.readUInt16LE(at + 28) +
      buffer.readUInt16LE(at + 30) +
      buffer.readUInt16LE(at + 32);
  }
}

/** Extension + size + content signature (zip for xlsx, UTF-8 text for csv). */
export function checkImportFile(file: ImportUpload | undefined): ImportFormat {
  if (!file) throw invalid('file is required');
  const extension = extname(file.originalname).slice(1).toLowerCase();
  if (extension !== 'xlsx' && extension !== 'csv') {
    throw invalid('Only .xlsx or .csv files can be imported');
  }
  if (file.size > MAX_IMPORT_BYTES || file.buffer.length > MAX_IMPORT_BYTES) {
    throw new AppError(ErrorCode.PAYLOAD_TOO_LARGE, 'File exceeds 5 MB');
  }
  if (extension === 'xlsx') {
    if (!ZIP.every((byte, i) => file.buffer[i] === byte)) {
      throw invalid('File content does not match its type');
    }
    assertXlsxBounds(file.buffer);
  } else {
    decodeCsv(file.buffer);
  }
  return extension;
}

type Cell = ExcelJS.CellValue;

/** Cell → text; date cells become `YYYY-MM-DD`. */
export function cellText(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : String(+value.toFixed(6));
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return String(value);
  }
  if ('richText' in value) return value.richText.map((r) => r.text).join('');
  if ('result' in value) return cellText(value.result);
  if ('text' in value) return String(value.text);
  return '';
}

/** First worksheet as a text grid (row 0 = header). */
export async function readGrid(
  buffer: Buffer,
  format: ImportFormat,
): Promise<string[][]> {
  if (format === 'csv') return parseCsv(decodeCsv(buffer));
  // Again here: the worker reads the stored file, not the checked upload.
  assertXlsxBounds(buffer);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw invalid('The spreadsheet could not be read');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  if (sheet.actualRowCount > MAX_ROWS + 1) {
    throw invalid(`At most ${MAX_ROWS} rows per import`);
  }
  const grid: string[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const values: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      values[col - 1] = cellText(cell.value);
    });
    grid[rowNumber - 1] = Array.from(values, (v) => v ?? '');
  });
  return Array.from(grid, (row) => row ?? []);
}
