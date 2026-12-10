import { formatDate, parseDate } from '../../core/common/dates';
import { schoolDate } from '../../core/common/school-time';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { collectedPaymentsWhere } from '../finance-core/collection-figures';
import { refundsPaidWhere } from '../payments/refunds/refunds-paid';
import { withheldBetween } from './withheld-deductions';

/**
 * Profit & loss on one basis, CASH: money that came in or went out between
 * `from` and `to` (inclusive).
 * - Fees: payments received (not reversed) − refunds paid back (approved).
 * - Other income: income received.
 * - Expenses: vendor bill / expense payments made (not bills raised).
 * - Payroll: salaries paid (payroll payments) + the deductions withheld from
 *   salaries (income tax, EOBI, other) whose salary was settled in the range
 *   (the payment that made it fully paid; approval day for a zero-net line).
 *   A void that leaves the line owing books the reversal in the void month.
 *   Only what the pay could cover counts; the rest carries to next month.
 *   Withheld money is still a staff cost even though staff did not get it.
 */
export const PROFIT_LOSS_BASIS = 'CASH' as const;

export interface NamedAmount {
  name: string;
  amountMinor: bigint;
}

export interface ProfitLossInputs {
  feeReceivedMinor: bigint;
  feeRefundedMinor: bigint;
  otherIncome: NamedAmount[];
  expensesPaid: NamedAmount[];
  salariesPaidMinor: bigint;
  withheldMinor: bigint;
}

export interface ProfitLossLine {
  section: 'INCOME' | 'EXPENSE';
  item: string;
  amountMinor: bigint;
}

export interface ProfitLossFigures {
  lines: ProfitLossLine[];
  totalIncomeMinor: bigint;
  totalExpensesMinor: bigint;
  netMinor: bigint;
}

/** Runs whose salaries are approved (withheld deductions are owed). */
const PAYROLL_APPROVED = [
  'APPROVED',
  'PARTIALLY_PAID',
  'PAID',
  'CLOSED',
] as const;

export function buildProfitLoss(inputs: ProfitLossInputs): ProfitLossFigures {
  const lines: ProfitLossLine[] = [
    {
      section: 'INCOME',
      item: 'Fee collections',
      amountMinor: inputs.feeReceivedMinor,
    },
  ];
  if (inputs.feeRefundedMinor > 0n) {
    lines.push({
      section: 'INCOME',
      item: 'Fee refunds paid',
      amountMinor: -inputs.feeRefundedMinor,
    });
  }
  for (const income of inputs.otherIncome) {
    lines.push({
      section: 'INCOME',
      item: income.name,
      amountMinor: income.amountMinor,
    });
  }
  for (const expense of inputs.expensesPaid) {
    lines.push({
      section: 'EXPENSE',
      item: expense.name,
      amountMinor: expense.amountMinor,
    });
  }
  lines.push({
    section: 'EXPENSE',
    item: 'Salaries paid',
    amountMinor: inputs.salariesPaidMinor,
  });
  if (inputs.withheldMinor !== 0n) {
    lines.push({
      section: 'EXPENSE',
      item: 'Salary deductions withheld (tax, EOBI, other)',
      amountMinor: inputs.withheldMinor,
    });
  }
  const sum = (section: ProfitLossLine['section']) =>
    lines
      .filter((line) => line.section === section)
      .reduce((total, line) => total + line.amountMinor, 0n);
  const totalIncomeMinor = sum('INCOME');
  const totalExpensesMinor = sum('EXPENSE');
  return {
    lines,
    totalIncomeMinor,
    totalExpensesMinor,
    netMinor: totalIncomeMinor - totalExpensesMinor,
  };
}

/**
 * Expense payments as P&L movements in `from`..`to` (audit F-04): +amount in
 * the month it was paid, −amount in the month (school time) it was voided.
 * A payment paid and voided inside the range nets to zero; a void made
 * before the payment date is booked on the payment date.
 */
export function expensePaymentMovements(
  payments: readonly {
    amountMinor: bigint;
    paidOn: Date;
    voidedAt: Date | null;
    expense: { categoryId: string };
  }[],
  from: string,
  to: string,
): { key: string; amountMinor: bigint }[] {
  const inRange = (day: string) => day >= from && day <= to;
  const moves: { key: string; amountMinor: bigint }[] = [];
  for (const p of payments) {
    const key = p.expense.categoryId;
    const paidDay = formatDate(p.paidOn);
    if (inRange(paidDay)) moves.push({ key, amountMinor: p.amountMinor });
    if (!p.voidedAt) continue;
    // A payment dated in the future but voided before that date never
    // happened: its void lands on the payment date, so the two net to zero.
    const voidDay = schoolDate(p.voidedAt);
    if (inRange(voidDay > paidDay ? voidDay : paidDay))
      moves.push({ key, amountMinor: -p.amountMinor });
  }
  return moves;
}

/**
 * Salary paid in `from`..`to`, void-aware like {@link expensePaymentMovements}:
 * a payment counts in the month it was paid and a void is booked as a
 * negative in the month (school time) it was voided, so voiding never
 * rewrites a past or closed month.
 */
export function salaryPaidBetween(
  payments: readonly {
    amountMinor: bigint;
    paidOn: Date;
    voidedAt: Date | null;
  }[],
  from: string,
  to: string,
): bigint {
  return expensePaymentMovements(
    payments.map((p) => ({ ...p, expense: { categoryId: '' } })),
    from,
    to,
  ).reduce((total, move) => total + move.amountMinor, 0n);
}

/** Group amounts by a key and name each group (unknown keys → `fallback`). */
function named(
  groups: { key: string; amountMinor: bigint }[],
  names: ReadonlyMap<string, string>,
  fallback: string,
): NamedAmount[] {
  const totals = new Map<string, bigint>();
  for (const group of groups) {
    totals.set(group.key, (totals.get(group.key) ?? 0n) + group.amountMinor);
  }
  return [...totals].map(([key, amountMinor]) => ({
    name: names.get(key) ?? fallback,
    amountMinor,
  }));
}

export async function loadProfitLoss(
  prisma: PrismaService,
  branchId: string,
  from: string,
  to: string,
): Promise<ProfitLossFigures> {
  const range = { gte: parseDate(from), lte: parseDate(to) };
  // Approval instants are UTC; a day earlier covers the school time zone.
  const approvedSince = new Date(parseDate(from).getTime() - 86_400_000);
  // Void instants are UTC; a day either side covers the school time zone.
  const voidedInRange = {
    gte: approvedSince,
    lt: new Date(parseDate(to).getTime() + 2 * 86_400_000),
  };
  const [fees, refunds, incomeGroups, expensePayments, salaries, withheld] =
    await Promise.all([
      prisma.payment.aggregate({
        // Same "collected" definition as the dashboard (audit F-14).
        where: { AND: [{ branchId }, collectedPaymentsWhere(range)] },
        _sum: { amountMinor: true },
      }),
      prisma.refund.aggregate({
        where: refundsPaidWhere({ branchId }, from, to),
        _sum: { amountMinor: true },
      }),
      prisma.income.groupBy({
        by: ['categoryId'],
        where: { branchId, receivedOn: range },
        _sum: { amountMinor: true },
      }),
      prisma.expensePayment.findMany({
        // Paid in the range, or voided in it (a void is booked in its own
        // month, so a closed month is never rewritten; audit F-04/F-12).
        where: {
          expense: { branchId },
          OR: [{ paidOn: range }, { voidedAt: voidedInRange }],
        },
        select: {
          amountMinor: true,
          paidOn: true,
          voidedAt: true,
          expense: { select: { categoryId: true } },
        },
      }),
      prisma.payrollPayment.findMany({
        // Paid in the range, or voided in it: a void is booked in its own
        // month like an expense void, so a closed month is never rewritten.
        where: {
          run: { branchId },
          OR: [{ paidOn: range }, { voidedAt: voidedInRange }],
        },
        select: { amountMinor: true, paidOn: true, voidedAt: true },
      }),
      prisma.payrollLine.findMany({
        // Lines with a payment made or voided in the range (a void books the
        // reversal in its own month), or zero-net lines approved around it.
        where: {
          run: { branchId, status: { in: [...PAYROLL_APPROVED] } },
          OR: [
            { payments: { some: { paidOn: range } } },
            { payments: { some: { voidedAt: voidedInRange } } },
            { netMinor: 0n, run: { approvedAt: { gte: approvedSince } } },
          ],
        },
        select: {
          netMinor: true,
          basicMinor: true,
          allowancesMinor: true,
          overtimeMinor: true,
          leaveDeductionMinor: true,
          deductionsMinor: true,
          detail: true,
          payments: {
            select: { amountMinor: true, paidOn: true, voidedAt: true },
          },
          run: { select: { approvedAt: true } },
        },
      }),
    ]);
  const expenseCategoryIds = [
    ...new Set(expensePayments.map((p) => p.expense.categoryId)),
  ];
  const [incomeCategories, expenseCategories] = await Promise.all([
    prisma.incomeCategory.findMany({
      where: { id: { in: incomeGroups.map((g) => g.categoryId) } },
      select: { id: true, name: true },
    }),
    prisma.expenseCategory.findMany({
      where: { id: { in: expenseCategoryIds } },
      select: { id: true, name: true },
    }),
  ]);
  return buildProfitLoss({
    feeReceivedMinor: fees._sum.amountMinor ?? 0n,
    feeRefundedMinor: refunds._sum.amountMinor ?? 0n,
    otherIncome: named(
      incomeGroups.map((g) => ({
        key: g.categoryId,
        amountMinor: g._sum.amountMinor ?? 0n,
      })),
      new Map(incomeCategories.map((c) => [c.id, c.name])),
      'Other income',
    ),
    expensesPaid: named(
      expensePaymentMovements(expensePayments, from, to),
      new Map(expenseCategories.map((c) => [c.id, c.name])),
      'Expense',
    ),
    salariesPaidMinor: salaryPaidBetween(salaries, from, to),
    withheldMinor: withheldBetween(withheld, from, to),
  });
}
