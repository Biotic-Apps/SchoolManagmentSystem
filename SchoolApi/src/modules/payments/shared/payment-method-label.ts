const LABELS: Record<string, string> = {
  CASH: 'Cash',
  BANK: 'Bank transfer',
  CHEQUE: 'Cheque',
  ONLINE: 'Online',
  WALLET: 'Mobile wallet',
  OTHER: 'Other',
};

/** How a payment was made, as printed for families ("CASH" → "Cash"). */
export function paymentMethodLabel(method: string): string {
  return LABELS[method] ?? method;
}
