import { formatMinor } from '../../finance-core/money';
import { balanceOf } from '../../finance-core/invoice-state';
import { printDate } from '../challans/challan-data';

export interface InvoiceIssuedFacts {
  invoiceNo: string;
  totalMinor: bigint;
  /** Already paid at issue, i.e. taken from the student's advance credit. */
  paidMinor: bigint;
  currency: string;
  dueDate: Date;
}

/** Guardian alert when an invoice is issued; says so when advance credit already paid it. */
export function invoiceIssuedMessage(facts: InvoiceIssuedFacts): {
  title: string;
  body: string;
} {
  const money = (value: bigint) => formatMinor(value, facts.currency);
  const invoice = `Invoice ${facts.invoiceNo} of ${money(facts.totalMinor)}`;
  const balance = balanceOf(facts);
  if (balance <= 0n) {
    return {
      title: 'Fee invoice paid from advance',
      body: `${invoice} was issued and paid in full from your advance credit. Nothing is due.`,
    };
  }
  const due = `is due on ${printDate(facts.dueDate)}`;
  return {
    title: 'Fee invoice issued',
    body:
      facts.paidMinor > 0n
        ? `${invoice} was issued; ${money(facts.paidMinor)} was paid from your advance credit and ${money(balance)} ${due}.`
        : `${invoice} ${due}.`,
  };
}
