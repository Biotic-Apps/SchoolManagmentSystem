import { formatMinor } from '../../finance-core/money';

export interface RefundApprovedFacts {
  studentName: string;
  amountMinor: bigint;
  currency: string;
  receiptNo: string;
  /** Student ledger balance after the refund (negative = advance credit). */
  balanceMinor: bigint;
}

/** Refund-approved alert to guardians (in-app and push share the text). */
export function refundApprovedMessage(facts: RefundApprovedFacts): {
  title: string;
  body: string;
} {
  const money = (value: bigint) => formatMinor(value, facts.currency);
  const balance =
    facts.balanceMinor > 0n
      ? `Balance due ${money(facts.balanceMinor)}.`
      : facts.balanceMinor < 0n
        ? `Advance credit left ${money(-facts.balanceMinor)}.`
        : 'No dues left.';
  return {
    title: 'Fee refund approved',
    body: `A refund of ${money(facts.amountMinor)} for ${facts.studentName} (receipt ${facts.receiptNo}) was approved and will be paid back by the school office. ${balance}`,
  };
}
