import type { PrismaService } from '../../../core/prisma/prisma.service';
import { Scope } from '../../../core/rbac/scope/scope';
import { OnlinePaymentsService } from './online-payments.service';

/** Audit S17: online payment status needs read scope on the payment's branch. */
describe('OnlinePaymentsService branch scope', () => {
  const record = {
    id: 'op-1',
    schoolId: 's1',
    branchId: 'branch-b',
    invoiceId: 'inv-1',
    gateway: 'jazzcash',
    status: 'SUCCESS',
    amountMinor: 500_000n,
    currency: 'PKR',
    gatewayRef: 'T1',
    paymentId: null,
    createdAt: new Date('2026-12-01T00:00:00Z'),
  };
  const prisma = {
    onlinePayment: {
      findUnique: jest.fn().mockResolvedValue(record),
      findMany: jest.fn().mockResolvedValue([record]),
    },
    invoice: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'inv-1',
        schoolId: 's1',
        branchId: 'branch-b',
        studentId: 'ali',
      }),
    },
  } as unknown as PrismaService;
  const deps = Array.from({ length: 7 }, () => ({}));
  const service = new OnlinePaymentsService(
    prisma,
    ...(deps as unknown as [never, never, never, never, never, never, never]),
  );
  const branchA = Scope.createLimited({
    schoolIds: [],
    branchIds: ['branch-a'],
    sectionIds: [],
    memberSchoolIds: ['s1'],
    memberBranchIds: ['branch-a'],
  });
  const branchB = Scope.createLimited({
    schoolIds: [],
    branchIds: ['branch-b'],
    sectionIds: [],
    memberSchoolIds: ['s1'],
    memberBranchIds: ['branch-b'],
  });

  it("hides another branch's online payments", async () => {
    await expect(service.getStatus(branchA, 'op-1')).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      service.listForInvoice(branchA, 'inv-1'),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('shows them to staff of that branch', async () => {
    await expect(service.getStatus(branchB, 'op-1')).resolves.toMatchObject({
      id: 'op-1',
    });
    await expect(
      service.listForInvoice(branchB, 'inv-1'),
    ).resolves.toHaveLength(1);
  });
});
