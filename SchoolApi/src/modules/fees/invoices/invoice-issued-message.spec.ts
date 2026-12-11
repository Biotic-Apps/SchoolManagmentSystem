import { invoiceIssuedMessage } from './invoice-issued-message';

const facts = {
  invoiceNo: 'INV-MAIN-202612-0001',
  totalMinor: 500_000n,
  paidMinor: 0n,
  currency: 'PKR',
  dueDate: new Date('2026-12-30T00:00:00Z'),
};

describe('invoiceIssuedMessage', () => {
  it('prints the due date in a readable form, not ISO', () => {
    expect(invoiceIssuedMessage(facts)).toEqual({
      title: 'Fee invoice issued',
      body: 'Invoice INV-MAIN-202612-0001 of PKR 5,000.00 is due on 30-Dec-2026.',
    });
  });

  it('does not call an invoice due when advance credit paid all of it', () => {
    const message = invoiceIssuedMessage({ ...facts, paidMinor: 500_000n });
    expect(message.title).toBe('Fee invoice paid from advance');
    expect(message.body).toBe(
      'Invoice INV-MAIN-202612-0001 of PKR 5,000.00 was issued and paid in full from your advance credit. Nothing is due.',
    );
  });

  it('states the part paid from advance and the remaining balance', () => {
    expect(invoiceIssuedMessage({ ...facts, paidMinor: 120_050n }).body).toBe(
      'Invoice INV-MAIN-202612-0001 of PKR 5,000.00 was issued; PKR 1,200.50 was paid from your advance credit and PKR 3,799.50 is due on 30-Dec-2026.',
    );
  });
});
