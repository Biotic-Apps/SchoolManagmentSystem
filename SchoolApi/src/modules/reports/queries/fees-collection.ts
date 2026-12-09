import { formatDate, parseDate } from '../../../core/common/dates';
import { schoolDate } from '../../../core/common/school-time';
import {
  collectedPaymentsWhere,
  collectionFigures,
} from '../../finance-core/collection-figures';
import { refundsPaidWhere } from '../../payments/refunds/refunds-paid';
import type { ReportRow } from '../report-table';
import { branchName, str, type ReportQuery } from './report-query';

export interface CollectionGroup {
  date: string;
  method: string;
  userId: string;
  count: number;
  amountMinor: bigint;
}

/**
 * Report rows: payments received per day, method and cashier, then refunds
 * paid back (negative amounts) per day, method and requester, then received,
 * refunded and net totals. Net is the "collected" figure used by the
 * dashboard, branch comparison and P&L (audit F-14).
 */
export function collectionRows(
  received: readonly CollectionGroup[],
  refunded: readonly CollectionGroup[],
  names: ReadonlyMap<string, string>,
): ReportRow[] {
  const order = (a: ReportRow, b: ReportRow) =>
    String(a.date).localeCompare(String(b.date)) ||
    String(a.method).localeCompare(String(b.method)) ||
    String(a.cashier).localeCompare(String(b.cashier));
  const row = (type: string, g: CollectionGroup, sign: bigint): ReportRow => ({
    date: g.date,
    type,
    method: g.method,
    cashier: names.get(g.userId) ?? '',
    payments: g.count,
    amount: sign * g.amountMinor,
  });
  const sum = (groups: readonly CollectionGroup[]) =>
    groups.reduce((total, g) => total + g.amountMinor, 0n);
  const count = (groups: readonly CollectionGroup[]) =>
    groups.reduce((n, g) => n + g.count, 0);
  const figures = collectionFigures(sum(received), sum(refunded));
  const total = (date: string, payments: number | null, amount: bigint) => ({
    date,
    type: null,
    method: null,
    cashier: null,
    payments,
    amount,
  });
  const rows: ReportRow[] = [
    ...received.map((g) => row('Received', g, 1n)).sort(order),
    ...refunded.map((g) => row('Refund', g, -1n)).sort(order),
    total('Total received', count(received), figures.grossMinor),
  ];
  if (refunded.length > 0) {
    rows.push(total('Total refunded', count(refunded), -figures.refundedMinor));
  }
  rows.push(total('Net collected', null, figures.netMinor));
  return rows;
}

/** Recorded payments (reversed ones excluded) and refunds paid, per day. */
export const feesCollection: ReportQuery = async ({ prisma, params }) => {
  const branchId = str(params, 'branchId');
  const from = str(params, 'from');
  const to = str(params, 'to');
  const [groups, refunds] = await Promise.all([
    prisma.payment.groupBy({
      by: ['receivedOn', 'method', 'receivedById'],
      where: {
        AND: [
          { branchId },
          collectedPaymentsWhere({ gte: parseDate(from), lte: parseDate(to) }),
        ],
      },
      _sum: { amountMinor: true },
      _count: { _all: true },
    }),
    prisma.refund.findMany({
      where: refundsPaidWhere({ branchId }, from, to),
      select: {
        decidedAt: true,
        method: true,
        requestedById: true,
        amountMinor: true,
      },
    }),
  ]);
  const received: CollectionGroup[] = groups.map((g) => ({
    date: formatDate(g.receivedOn),
    method: g.method,
    userId: g.receivedById,
    count: g._count._all,
    amountMinor: g._sum.amountMinor ?? 0n,
  }));
  // Refunds are dated by the school day they were approved (paid out).
  const refundGroups = new Map<string, CollectionGroup>();
  for (const refund of refunds) {
    const date = refund.decidedAt ? schoolDate(refund.decidedAt) : from;
    const key = `${date}|${refund.method}|${refund.requestedById}`;
    const group = refundGroups.get(key) ?? {
      date,
      method: refund.method,
      userId: refund.requestedById,
      count: 0,
      amountMinor: 0n,
    };
    group.count += 1;
    group.amountMinor += refund.amountMinor;
    refundGroups.set(key, group);
  }
  const refunded = [...refundGroups.values()];
  const userIds = [...new Set([...received, ...refunded].map((g) => g.userId))];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true },
  });
  const names = new Map(users.map((u) => [u.id, u.name]));
  return {
    title: `Fee collection — ${await branchName(prisma, branchId)} — ${from} to ${to}`,
    columns: [
      { key: 'date', header: 'Date' },
      { key: 'type', header: 'Type' },
      { key: 'method', header: 'Method' },
      { key: 'cashier', header: 'Received / refunded by' },
      { key: 'payments', header: 'Count', kind: 'int' },
      { key: 'amount', header: 'Amount', kind: 'money' },
    ],
    rows: collectionRows(received, refunded, names),
  };
};
