import { previewOf, type StoredRow } from './run-checks';

const row = (n: number, data: Record<string, unknown>, bad = false) =>
  ({
    row: n,
    data,
    errors: bad ? [{ row: n, column: 'x', message: 'bad' }] : [],
  }) as unknown as StoredRow;

describe('previewOf', () => {
  it('keeps parser order and flattens the guardian in place, without an empty parent column', () => {
    const preview = previewOf([
      row(
        2,
        { name: 'A', dob: '2015-01-01', guardian: null, address: null },
        true,
      ),
      row(3, {
        name: 'B',
        dob: '2016-01-01',
        sectionId: 'x',
        guardian: { name: 'G', phone: '+92300' },
        address: 'Street',
      }),
    ]);
    expect(preview.columns).toEqual([
      'row',
      'valid',
      'name',
      'dob',
      'guardianName',
      'guardianPhone',
      'address',
    ]);
    expect(preview.rows[0]).not.toHaveProperty('guardian');
    expect(preview.rows[1]).toMatchObject({ guardianName: 'G', valid: true });
  });
});
