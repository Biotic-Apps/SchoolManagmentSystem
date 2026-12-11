/** How a column is formatted: money values are bigint minor units. */
export type ColumnKind = 'text' | 'int' | 'money' | 'percent' | 'date';

export interface ReportColumn {
  key: string;
  header: string;
  kind?: ColumnKind;
}

export type ReportValue = string | number | bigint | null;
export type ReportRow = Record<string, ReportValue>;

/** What every report query returns; rendered to CSV, XLSX or PDF. */
export interface ReportTable {
  title: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  /** Grand total, printed (bold in PDF/XLSX) after the rows when there are any. */
  total?: ReportRow;
}

/** Data rows plus the grand-total row, as every format prints them. */
export function rowsWithTotal(table: ReportTable): ReportRow[] {
  return table.total && table.rows.length > 0
    ? [...table.rows, table.total]
    : table.rows;
}

/** Grand-total row: `keys` summed over `rows`, "Total" under `labelKey`. */
export function totalRow(
  rows: readonly ReportRow[],
  labelKey: string,
  keys: readonly string[],
): ReportRow {
  const total: ReportRow = { [labelKey]: 'Total' };
  for (const key of keys) {
    let minor = 0n;
    let count = 0;
    let isMoney = false;
    for (const row of rows) {
      const value = row[key];
      if (typeof value === 'bigint') {
        minor += value;
        isMoney = true;
      } else if (typeof value === 'number') {
        count += value;
      }
    }
    total[key] = isMoney ? minor : count;
  }
  return total;
}

/** Money headers name the currency: `Amount (PKR)`. */
export function withCurrency(
  table: ReportTable,
  currency: string,
): ReportTable {
  return {
    ...table,
    columns: table.columns.map((column) =>
      column.kind === 'money'
        ? { ...column, header: `${column.header} (${currency})` }
        : column,
    ),
  };
}

/** Percent with one decimal, `null` when there is no base. */
export function percent(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part * 1000) / whole) / 10;
}
