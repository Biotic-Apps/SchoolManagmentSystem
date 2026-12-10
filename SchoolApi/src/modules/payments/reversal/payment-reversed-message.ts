import { formatMinor } from '../../finance-core/money';

export interface PaymentReversedFacts {
  studentName: string;
  amountMinor: bigint;
  currency: string;
  receiptNo: string;
  /** Student ledger balance after the reversal (negative = advance credit). */
  balanceMinor: bigint;
}

/** Fee-reversed alert to guardians (in-app, push and SMS share the text). */
export function paymentReversedMessage(facts: PaymentReversedFacts): {
  title: string;
  body: string;
} {
  const money = (value: bigint) => formatMinor(value, facts.currency);
  const balance =
    facts.balanceMinor > 0n
      ? `Balance due now ${money(facts.balanceMinor)}.`
      : facts.balanceMinor < 0n
        ? `No dues left; advance credit ${money(-facts.balanceMinor)}.`
        : 'No dues left.';
  return {
    title: 'Fee payment reversed',
    body: `The ${money(facts.amountMinor)} payment for ${facts.studentName} (receipt ${facts.receiptNo}) was reversed. ${balance}`,
  };
}
