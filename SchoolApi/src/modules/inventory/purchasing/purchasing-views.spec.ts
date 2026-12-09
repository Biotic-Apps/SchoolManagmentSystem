import { billedOf } from './purchasing-views';

describe('billedOf (audit F-09)', () => {
  it('sums the live bills of an order and returns the newest id', () => {
    const bills = [
      { id: 'new', purchaseOrderId: 'po', amountMinor: 300n },
      { id: 'old', purchaseOrderId: 'po', amountMinor: 700n },
      { id: 'other', purchaseOrderId: 'po2', amountMinor: 50n },
    ];
    expect(billedOf(bills, 'po')).toEqual({
      expenseId: 'new',
      billedMinor: 1000n,
    });
    expect(billedOf(bills, 'none')).toEqual({
      expenseId: null,
      billedMinor: 0n,
    });
  });
});
