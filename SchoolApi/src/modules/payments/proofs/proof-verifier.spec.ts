import type { PaymentProof } from '../../../generated/prisma/client';
import type { AuditService } from '../../../core/audit/audit.service';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { LedgerService } from '../../finance-core/ledger.service';
import type { PaymentFollowup } from '../payments/payment-followup';
import type { PaymentRecorder } from '../payments/payment-recorder';
import { ProofVerifier, verifiedAmount } from './proof-verifier';

describe('verifiedAmount (audit F-06)', () => {
  it('defaults to the claimed amount', () => {
    expect(verifiedAmount(500_000n)).toBe(500_000n);
  });

  it('lets the accountant lower it to what the statement shows', () => {
    expect(verifiedAmount(500_000n, 400_000n)).toBe(400_000n);
  });

  it('never more than claimed, never zero', () => {
    expect(() => verifiedAmount(500_000n, 500_001n)).toThrow();
    expect(() => verifiedAmount(500_000n, 0n)).toThrow();
  });
});

describe('ProofVerifier duplicate reference (audit F-06)', () => {
  const proof = {
    id: 'proof-2',
    schoolId: 's1',
    branchId: 'b1',
    studentId: 'zainab',
    invoiceId: 'inv',
    amountMinor: 500_000n,
    method: 'BANK',
    reference: ' TXN123 ',
    status: 'SUBMITTED',
  } as unknown as PaymentProof;

  function setup(existingReceipts: string[]) {
    const tx = {
      payment: {
        findMany: jest
          .fn()
          .mockResolvedValue(
            existingReceipts.map((receiptNo) => ({ receiptNo })),
          ),
      },
      paymentProof: {
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn(),
      },
      invoice: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'inv',
          status: 'ISSUED',
          totalMinor: 500_000n,
          paidMinor: 0n,
        }),
      },
    };
    const prisma = {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      student: {
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ firstName: 'Zainab', lastName: 'K' }),
      },
    } as unknown as PrismaService;
    const recorder = {
      record: jest.fn().mockResolvedValue({
        id: 'pay',
        receiptNo: 'R-2',
        unallocatedMinor: 0n,
      }),
    };
    const verifier = new ProofVerifier(
      prisma,
      { lockStudent: jest.fn() } as unknown as LedgerService,
      recorder as unknown as PaymentRecorder,
      { afterRecord: jest.fn() } as unknown as PaymentFollowup,
      { stage: jest.fn() } as unknown as AuditService,
    );
    return { verifier, tx, recorder };
  }

  it('refuses a bank reference that is already on a payment', async () => {
    const { verifier, tx, recorder } = setup(['R-1']);
    await expect(
      verifier.verify({ id: 'acc' } as AuthUser, proof, new Date()),
    ).rejects.toThrow(/TXN123 is already recorded \(R-1\)/);
    expect(recorder.record).not.toHaveBeenCalled();
    expect(tx.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          schoolId: 's1',
          reference: { equals: 'TXN123', mode: 'insensitive' },
        }) as object,
      }),
    );
  });

  it('verifies with confirmation, for the corrected amount', async () => {
    const { verifier, recorder } = setup(['R-1']);
    await verifier.verify({ id: 'acc' } as AuthUser, proof, new Date(), {
      confirmDuplicateReference: true,
      amountMinor: 400_000n,
    });
    expect(recorder.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        amountMinor: 400_000n,
        allocations: [{ invoiceId: 'inv', amountMinor: 400_000n }],
      }),
    );
  });
});
