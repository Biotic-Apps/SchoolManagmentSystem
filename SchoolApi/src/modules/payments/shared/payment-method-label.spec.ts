import { paymentMethodLabel } from './payment-method-label';

describe('paymentMethodLabel', () => {
  it('prints each method in words, not the stored code', () => {
    expect(paymentMethodLabel('CASH')).toBe('Cash');
    expect(paymentMethodLabel('BANK')).toBe('Bank transfer');
    expect(paymentMethodLabel('CHEQUE')).toBe('Cheque');
    expect(paymentMethodLabel('ONLINE')).toBe('Online');
    expect(paymentMethodLabel('WALLET')).toBe('Mobile wallet');
    expect(paymentMethodLabel('OTHER')).toBe('Other');
  });

  it('keeps an unknown value as it is', () => {
    expect(paymentMethodLabel('CRYPTO')).toBe('CRYPTO');
  });
});
