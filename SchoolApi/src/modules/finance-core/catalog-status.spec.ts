import { AppError } from '../../core/common/errors/app-error';
import { nextCatalogStatus } from './catalog-status';

describe('nextCatalogStatus', () => {
  it('archives and restores', () => {
    expect(nextCatalogStatus('ACTIVE', 'archive', 'Vendor')).toBe('ARCHIVED');
    expect(nextCatalogStatus('ARCHIVED', 'restore', 'Vendor')).toBe('ACTIVE');
  });

  it('refuses a no-op', () => {
    expect(() => nextCatalogStatus('ARCHIVED', 'archive', 'Vendor')).toThrow(
      AppError,
    );
    expect(() => nextCatalogStatus('ACTIVE', 'restore', 'Vendor')).toThrow(
      AppError,
    );
  });
});
