import { refundApprovedMessage } from './refund-approved-message';

const facts = {
  studentName: 'Ali Khan',
  amountMinor: 49_950n,
  currency: 'PKR',
  receiptNo: 'RCT-MAIN-2026-0002',
  balanceMinor: 0n,
};

describe('refundApprovedMessage', () => {
  it('states the amount, the receipt and that nothing is due', () => {
    expect(refundApprovedMessage(facts)).toEqual({
      title: 'Fee refund approved',
      body: 'A refund of PKR 499.50 for Ali Khan (receipt RCT-MAIN-2026-0002) was approved and will be paid back by the school office. No dues left.',
    });
  });

  it('mentions advance credit still held', () => {
    expect(
      refundApprovedMessage({ ...facts, balanceMinor: -10_000n }).body,
    ).toMatch(/Advance credit left PKR 100\.00\.$/);
  });

  it('mentions a balance still due', () => {
    expect(
      refundApprovedMessage({ ...facts, balanceMinor: 25_000n }).body,
    ).toMatch(/Balance due PKR 250\.00\.$/);
  });
});
