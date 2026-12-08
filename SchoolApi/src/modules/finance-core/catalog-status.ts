import type { RecordStatus } from '../../generated/prisma/client';
import { conflict } from '../../core/common/errors/errors';

/**
 * Archive/restore of a school-wide finance catalogue entry (vendor, category):
 * archived entries keep their history but disappear from pickers.
 */
export function nextCatalogStatus(
  current: RecordStatus,
  action: 'archive' | 'restore',
  label: string,
): RecordStatus {
  const target: RecordStatus = action === 'archive' ? 'ARCHIVED' : 'ACTIVE';
  if (current === target) {
    throw conflict(
      `${label} is already ${action === 'archive' ? 'archived' : 'active'}`,
    );
  }
  return target;
}
