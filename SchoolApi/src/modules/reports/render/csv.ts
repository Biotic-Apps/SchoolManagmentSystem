import {
  rowsWithTotal,
  type ReportColumn,
  type ReportTable,
  type ReportValue,
} from '../report-table';
import { cellText } from './cell-format';

const BOM = String.fromCharCode(0xfeff);

/** RFC 4180 field: quoted when it holds a comma, quote, CR or LF. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Spreadsheet formula injection (audit S7): a text cell starting with
 * = + - @ TAB or CR runs as a formula in Excel, so it is prefixed with `'`.
 * Only string values of text columns — numbers and money stay numeric.
 */
export function csvCell(column: ReportColumn, value: ReportValue): string {
  const text = cellText(column, value);
  const isText =
    typeof value === 'string' && (!column.kind || column.kind === 'text');
  return csvField(isText && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
}

/** UTF-8 with BOM (Excel opens Urdu names correctly), CRLF line ends. */
export function renderCsv(table: ReportTable): Buffer {
  const lines = [
    table.columns.map((c) => csvField(c.header)).join(','),
    ...rowsWithTotal(table).map((row) =>
      table.columns.map((c) => csvCell(c, row[c.key])).join(','),
    ),
  ];
  return Buffer.from(BOM + lines.join('\r\n') + '\r\n', 'utf8');
}
