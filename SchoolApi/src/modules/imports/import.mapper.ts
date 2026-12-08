import type { ImportBatch } from '../../generated/prisma/client';
import type {
  ImportDetailDto,
  ImportRowErrorDto,
  ImportSummaryDto,
  ImportTotalsDto,
} from './dto/import.dto';

export type BatchRow = ImportBatch & {
  createdBy?: { id: string; name: string } | null;
};

const iso = (value: Date | null) => (value ? value.toISOString() : null);

function totals(value: unknown): ImportTotalsDto {
  const t = (value ?? {}) as Partial<ImportTotalsDto>;
  return { rows: t.rows ?? 0, valid: t.valid ?? 0, invalid: t.invalid ?? 0 };
}

export function toSummary(batch: BatchRow): ImportSummaryDto {
  return {
    id: batch.id,
    kind: batch.kind,
    status: batch.status,
    branchId: batch.branchId,
    sessionId: batch.sessionId,
    fileName: batch.fileName,
    totals: totals(batch.totals),
    createdAt: batch.createdAt.toISOString(),
    startedAt: batch.createdAt.toISOString(),
    startedBy: batch.createdBy ?? null,
    committedAt: iso(batch.committedAt),
    revertedAt: iso(batch.revertedAt),
  };
}

type PreviewRow = Record<string, unknown>;

/** Stored preview: `{ columns, rows }`, or a bare row array from older imports. */
function previewParts(stored: unknown): {
  preview: PreviewRow[];
  previewColumns?: string[];
} {
  if (Array.isArray(stored)) return { preview: stored as PreviewRow[] };
  const value = stored as { columns?: unknown; rows?: unknown } | null;
  return {
    preview: Array.isArray(value?.rows) ? (value.rows as PreviewRow[]) : [],
    ...(Array.isArray(value?.columns) && {
      previewColumns: value.columns.filter(
        (column): column is string => typeof column === 'string',
      ),
    }),
  };
}

/** Never includes `rows` or `created` (internal; no passwords are kept). */
export function toDetail(batch: BatchRow): ImportDetailDto {
  return {
    ...toSummary(batch),
    errors: (Array.isArray(batch.errors) ? batch.errors : []).slice(
      0,
      500,
    ) as unknown as ImportRowErrorDto[],
    ...previewParts(batch.preview),
    reconciliation: (batch.reconciliation ?? null) as Record<
      string,
      unknown
    > | null,
    error: batch.error,
  };
}
