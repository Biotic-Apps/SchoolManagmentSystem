import type { PrismaService } from '../../core/prisma/prisma.service';
import {
  CertificateVerifyController,
  maskedName,
} from './certificate-verify.controller';

describe('certificate verification (audit S16 / D3)', () => {
  it('masks the student name to first name + initial', () => {
    expect(maskedName({ firstName: 'Ali', lastName: 'Hassan' })).toBe('Ali H.');
    expect(maskedName({ firstName: ' Sara ', lastName: 'khan' })).toBe(
      'Sara K.',
    );
    expect(maskedName({ firstName: 'Zain', lastName: '' })).toBe('Zain');
  });

  it('verifies a stored serial (old ones without a check code too) with a masked name', async () => {
    const findFirst = jest.fn().mockResolvedValue({
      type: 'CHARACTER',
      issuedOn: new Date('2026-11-27T00:00:00Z'),
      student: { firstName: 'Ali', lastName: 'Hassan' },
    });
    const controller = new CertificateVerifyController({
      certificate: { findFirst },
    } as unknown as PrismaService);
    const result = await controller.verify('CERT-CHARACTER-2026-0001');
    expect(result).toEqual({
      valid: true,
      type: 'CHARACTER',
      studentName: 'Ali H.',
      issuedOn: '2026-11-27',
    });
    const [query] = findFirst.mock.calls[0] as [{ where: object }];
    expect(query.where).toMatchObject({
      serialNo: 'CERT-CHARACTER-2026-0001',
    });
  });
});
