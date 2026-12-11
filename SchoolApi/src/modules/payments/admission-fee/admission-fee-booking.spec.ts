import type { Prisma } from '../../../generated/prisma/client';
import type { AuditService } from '../../../core/audit/audit.service';
import type { InvoiceLedgerService } from '../../finance-core/invoice-ledger.service';
import type { PaymentFollowup } from '../payments/payment-followup';
import type { PaymentRecorder } from '../payments/payment-recorder';
import { AdmissionFeeBooking } from './admission-fee-booking';

const input = {
  schoolId: 'school',
  branchId: 'branch',
  sessionId: 'session',
  sectionId: 'section',
  classId: 'class',
  studentId: 'student',
  amountMinor: 250_000n,
  method: 'CASH' as const,
  reference: ' R-17 ',
  actorId: 'principal',
};

function setup() {
  const tx = {
    feeHead: {
      upsert: jest.fn().mockResolvedValue({ id: 'head-adm' }),
    },
  };
  const invoice = {
    id: 'inv-1',
    invoiceNo: 'INV-MAIN-202612-0001',
    schoolId: 'school',
    branchId: 'branch',
    totalMinor: 250_000n,
  };
  const invoices = {
    create: jest.fn().mockResolvedValue({ id: 'inv-1' }),
    issue: jest.fn().mockResolvedValue(invoice),
  };
  const payment = {
    id: 'pay-1',
    receiptNo: 'RCT-MAIN-2026-0001',
    schoolId: 'school',
    branchId: 'branch',
    amountMinor: 250_000n,
    method: 'CASH',
    receivedOn: new Date('2026-12-11T00:00:00Z'),
  };
  const recorder = { record: jest.fn().mockResolvedValue(payment) };
  const booking = new AdmissionFeeBooking(
    invoices as unknown as InvoiceLedgerService,
    recorder as unknown as PaymentRecorder,
    { afterRecord: jest.fn() } as unknown as PaymentFollowup,
    { stage: jest.fn() } as unknown as AuditService,
  );
  return {
    booking,
    tx: tx as unknown as Prisma.TransactionClient,
    rawTx: tx,
    invoices,
    recorder,
    payment,
  };
}

describe('AdmissionFeeBooking (audit students I-2)', () => {
  it('bills the fee on the ADMISSION head, issues it and records the payment against it', async () => {
    const { booking, tx, rawTx, invoices, recorder, payment } = setup();
    const result = await booking.book(tx, input);

    expect(result).toBe(payment);
    expect(rawTx.feeHead.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { schoolId_code: { schoolId: 'school', code: 'ADMISSION' } },
        update: {},
      }),
    );
    expect(invoices.create).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        studentId: 'student',
        source: 'ADHOC',
        period: null,
        lines: [
          {
            feeHeadId: 'head-adm',
            description: 'Admission fee',
            amountMinor: 250_000n,
          },
        ],
      }),
    );
    expect(invoices.issue).toHaveBeenCalledWith(tx, 'inv-1', 'principal');
    expect(recorder.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        studentId: 'student',
        branchId: 'branch',
        amountMinor: 250_000n,
        method: 'CASH',
        reference: 'R-17',
        receivedById: 'principal',
        allocations: [{ invoiceId: 'inv-1', amountMinor: 250_000n }],
      }),
    );
  });

  it('records the payment in the mode the desk chose', async () => {
    const { booking, tx, recorder } = setup();
    await booking.book(tx, {
      ...input,
      method: 'BANK',
      reference: 'TXN-88231',
    });
    expect(recorder.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ method: 'BANK', reference: 'TXN-88231' }),
    );
  });

  it('books nothing for a zero amount', async () => {
    const { booking, tx, invoices, recorder } = setup();
    expect(await booking.book(tx, { ...input, amountMinor: 0n })).toBeNull();
    expect(invoices.create).not.toHaveBeenCalled();
    expect(recorder.record).not.toHaveBeenCalled();
  });
});
