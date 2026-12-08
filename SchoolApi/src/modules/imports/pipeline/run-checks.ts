import type { KindHandler } from '../kinds/import-kinds';
import type { Db, ImportTarget } from '../kinds/kind-handler';
import type { ParsedRow, RowError, SheetRow } from '../validation/sheet';

export type StoredRow = ParsedRow<Record<string, unknown>>;

/** parse → DB lookups → cross-row/DB checks. */
export async function validateRows(
  handler: KindHandler,
  rows: SheetRow[],
  db: Db,
  target: ImportTarget,
): Promise<StoredRow[]> {
  const parsed = rows.map((row) => handler.validator.parse(row));
  const ctx = await handler.validator.loadContext(db, target, parsed);
  handler.validator.check(parsed, ctx);
  return parsed as StoredRow[];
}

/**
 * Re-checks the stored valid rows against the DB as it is now (inside the
 * commit transaction). Returns the fresh rows and the context.
 */
export async function recheckRows(
  handler: KindHandler,
  stored: StoredRow[],
  db: Db,
  target: ImportTarget,
): Promise<{ rows: StoredRow[]; ctx: unknown; errors: RowError[] }> {
  const rows: StoredRow[] = stored
    .filter((row) => row.errors.length === 0)
    .map((row) => ({ row: row.row, data: { ...row.data }, errors: [] }));
  const ctx = await handler.validator.loadContext(db, target, rows);
  handler.validator.check(rows, ctx);
  return { rows, ctx, errors: rows.flatMap((row) => row.errors) };
}

export interface Totals {
  rows: number;
  valid: number;
  invalid: number;
}

export function totalsOf(rows: StoredRow[]): Totals {
  const invalid = rows.filter((row) => row.errors.length > 0).length;
  return { rows: rows.length, valid: rows.length - invalid, invalid };
}

const INTERNAL = /Id$/;

function previewValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        item && typeof item === 'object'
          ? Object.entries(item as Record<string, unknown>)
              .filter(
                ([k, v]) => !INTERNAL.test(k) && v !== null && v !== undefined,
              )
              .map(([, v]) => String(v))
              .join(':')
          : String(item),
      )
      .join('; ');
  }
  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const nestedKey = (key: string, inner: string): string =>
  `${key}${inner[0].toUpperCase()}${inner.slice(1)}`;

export interface ImportPreview {
  /** Column order as the template/parser defines it (jsonb storage loses key order). */
  columns: string[];
  rows: Record<string, unknown>[];
}

/**
 * First 20 rows for display: row number, validity, public fields flattened. A nested object
 * (the guardian) becomes its own columns at the parent's position; a row without it leaves them
 * blank instead of adding an always-empty parent column.
 */
export function previewOf(stored: StoredRow[]): ImportPreview {
  const sample = stored.slice(0, 20);
  const nested = new Set<string>();
  for (const row of sample)
    for (const [key, value] of Object.entries(row.data))
      if (isPlainObject(value)) nested.add(key);

  const columns = new Set<string>(['row', 'valid']);
  const rows = sample.map((row) => {
    const out: Record<string, unknown> = {
      row: row.row,
      valid: row.errors.length === 0,
    };
    for (const [key, value] of Object.entries(row.data)) {
      if (INTERNAL.test(key) || value === undefined) continue;
      if (nested.has(key)) {
        if (!isPlainObject(value)) continue;
        for (const [k, v] of Object.entries(value)) {
          if (INTERNAL.test(k)) continue;
          columns.add(nestedKey(key, k));
          out[nestedKey(key, k)] = v;
        }
      } else {
        columns.add(key);
        out[key] = previewValue(value);
      }
    }
    return out;
  });
  return { columns: orderColumns(sample, nested, columns), rows };
}

/** Parser order (the data object's key order, which follows the template), nested keys in place. */
function orderColumns(
  sample: StoredRow[],
  nested: Set<string>,
  present: Set<string>,
): string[] {
  const order: string[] = ['row', 'valid'];
  const seen = new Set(order);
  const push = (key: string) => {
    if (present.has(key) && !seen.has(key)) {
      seen.add(key);
      order.push(key);
    }
  };
  // Top-level keys in parser order first, so a nested object first seen on a later row keeps its slot.
  const slots = [...new Set(sample.flatMap((row) => Object.keys(row.data)))];
  for (const key of slots) {
    if (!nested.has(key)) {
      push(key);
      continue;
    }
    for (const row of sample) {
      const value = row.data[key];
      if (isPlainObject(value))
        for (const inner of Object.keys(value)) push(nestedKey(key, inner));
    }
  }
  for (const key of present) push(key);
  return order;
}
