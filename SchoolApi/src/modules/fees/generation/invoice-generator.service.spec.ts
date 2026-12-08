import { Logger } from '@nestjs/common';
import type { AuditService } from '../../../core/audit/audit.service';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type {
  InvoiceLedgerService,
  NewInvoice,
} from '../../finance-core/invoice-ledger.service';
import type { ActivityFeesService } from './activity-fees.service';
import type { GenerationContextService } from './generation-context.service';
import { InvoiceGeneratorService } from './invoice-generator.service';

const student = (studentId: string) => ({
  studentId,
  schoolId: 'school',
  sectionId: 'section',
  classId: 'class',
});

function setup(failFor: string[] = []) {
  const context = {
    calendar: jest
      .fn()
      .mockResolvedValue({ sessionStart: '2026-04', termStarts: [] }),
    plans: jest.fn().mockResolvedValue(
      new Map([
        [
          'class',
          {
            id: 'plan',
            snapshot: {
              revision: 1,
              lateFee: null,
              items: [
                {
                  feeHeadId: 'tuition',
                  amountMinor: 500_000n,
                  frequency: 'MONTHLY',
                  dueDay: 10,
                },
              ],
            },
          },
        ],
      ]),
    ),
    enrollments: jest
      .fn()
      .mockResolvedValue([student('ali'), student('zainab'), student('omar')]),
    alreadyInvoiced: jest.fn().mockResolvedValue(new Set()),
    concessions: jest.fn().mockResolvedValue(new Map()),
    onceBilled: jest.fn().mockResolvedValue(new Set()),
    headNames: jest.fn().mockResolvedValue(new Map([['tuition', 'Tuition']])),
    siblingDiscountRules: jest
      .fn()
      .mockResolvedValue([{ childIndex: 2, percentOff: 10 }]),
    siblingIndices: jest.fn().mockResolvedValue(
      new Map([
        ['ali', 1],
        ['zainab', 2],
        ['omar', 1],
      ]),
    ),
  } as unknown as GenerationContextService;
  const created: NewInvoice[] = [];
  const invoices = {
    create: jest.fn((_tx: unknown, input: NewInvoice) => {
      if (failFor.includes(input.studentId)) {
        return Promise.reject(new Error('raw database failure'));
      }
      created.push(input);
      return Promise.resolve({
        id: `inv-${input.studentId}`,
        invoiceNo: 'INV',
        schoolId: input.schoolId,
        branchId: input.branchId,
        totalMinor: 0n,
      });
    }),
  } as unknown as InvoiceLedgerService;
  const prisma = {
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn({})),
  } as unknown as PrismaService;
  const activities = {
    chargesByStudent: jest.fn().mockResolvedValue(new Map()),
  } as unknown as ActivityFeesService;
  const audit = { stage: jest.fn() } as unknown as AuditService;
  const service = new InvoiceGeneratorService(
    prisma,
    context,
    activities,
    invoices,
    audit,
  );
  const input = {
    branchId: 'branch',
    sessionId: 'session',
    period: '2027-01',
    actorId: 'actor',
  };
  return { service, created, input };
}

describe('InvoiceGeneratorService', () => {
  it('applies the sibling rule to the 2nd child only', async () => {
    const { service, created, input } = setup();
    const result = await service.generate(input);
    expect(result).toEqual({ count: 3, skipped: 0, failed: 0 });
    const discount = Object.fromEntries(
      created.map((i) => [i.studentId, i.siblingDiscountMinor]),
    );
    expect(discount).toEqual({ ali: 0n, zainab: 50_000n, omar: 0n });
  });

  it('counts a failing student and still invoices the rest', async () => {
    const { service, created, input } = setup(['zainab']);
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const result = await service.generate(input);
    expect(result).toEqual({ count: 2, skipped: 0, failed: 1 });
    expect(created.map((i) => i.studentId)).toEqual(['ali', 'omar']);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
