import {
  billedInvoicesWhere,
  collectedPaymentsWhere,
  collectionFigures,
} from '../../finance-core/collection-figures';
import { periodEnd, periodStart } from '../../finance-core/period';
import { refundsPaidWhere } from '../../payments/refunds/refunds-paid';
import { formatDate } from '../../../core/common/dates';
import { printDate } from '../../fees/challans/challan-data';
import { percent, totalRow } from '../report-table';
import { monthRange, str, type ReportQuery } from './report-query';

type Sums = Map<string, bigint>;
const sums = (
  rows: { branchId: string; _sum: { amountMinor: bigint | null } }[],
): Sums => new Map(rows.map((r) => [r.branchId, r._sum.amountMinor ?? 0n]));

/**
 * Per branch of a school: students, attendance %, billed, collected, expenses.
 * Billed and collected use the shared definitions (audit F-14): billed covers
 * every issued invoice of the month, collected is net of refunds paid.
 * Students are those enrolled on the month's last day (today while the month
 * is still running), so an old month's report does not change later.
 */
export const branchComparison: ReportQuery = async ({
  prisma,
  params,
  today,
}) => {
  const schoolId = str(params, 'schoolId');
  const month = str(params, 'month');
  const range = monthRange(month);
  const asOf = range.lte < today ? range.lte : today;
  const [
    school,
    branches,
    students,
    marks,
    billed,
    collected,
    refunded,
    expenses,
  ] = await Promise.all([
    prisma.school.findUnique({ where: { id: schoolId } }),
    prisma.branch.findMany({
      where: { schoolId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.enrollment.groupBy({
      by: ['branchId'],
      where: {
        schoolId,
        startDate: { lte: asOf },
        OR: [{ endDate: null }, { endDate: { gt: asOf } }],
      },
      _count: { _all: true },
    }),
    prisma.attendanceRegister.findMany({
      where: {
        schoolId,
        date: range,
        status: { in: ['SUBMITTED', 'LOCKED'] },
      },
      select: { branchId: true, entries: { select: { status: true } } },
    }),
    prisma.invoice.groupBy({
      by: ['branchId'],
      where: { AND: [{ schoolId }, billedInvoicesWhere(month)] },
      _sum: { totalMinor: true },
    }),
    prisma.payment.groupBy({
      by: ['branchId'],
      where: { AND: [{ schoolId }, collectedPaymentsWhere(range)] },
      _sum: { amountMinor: true },
    }),
    prisma.refund.groupBy({
      by: ['branchId'],
      where: refundsPaidWhere(
        { schoolId },
        formatDate(periodStart(month)),
        formatDate(periodEnd(month)),
      ),
      _sum: { amountMinor: true },
    }),
    prisma.expense.groupBy({
      by: ['branchId'],
      where: {
        schoolId,
        status: { notIn: ['DRAFT', 'REJECTED', 'CANCELLED'] },
        billDate: range,
      },
      _sum: { amountMinor: true },
    }),
  ]);
  const studentCount = new Map(
    students.map((s) => [s.branchId, s._count._all]),
  );
  const attendance = new Map<string, { present: number; base: number }>();
  for (const register of marks) {
    const a = attendance.get(register.branchId) ?? { present: 0, base: 0 };
    for (const e of register.entries) {
      if (e.status === 'LEAVE') continue;
      a.base += 2;
      if (e.status === 'PRESENT' || e.status === 'LATE') a.present += 2;
      if (e.status === 'HALF_DAY') a.present += 1;
    }
    attendance.set(register.branchId, a);
  }
  const billedBy = new Map(
    billed.map((b) => [b.branchId, b._sum.totalMinor ?? 0n]),
  );
  const collectedBy = sums(collected);
  const refundedBy = sums(refunded);
  const expensesBy = sums(expenses);
  const rows = branches.map((b) => {
    const a = attendance.get(b.id);
    return {
      branch: b.name,
      students: studentCount.get(b.id) ?? 0,
      attendance: a ? percent(a.present, a.base) : null,
      billed: billedBy.get(b.id) ?? 0n,
      collected: collectionFigures(
        collectedBy.get(b.id) ?? 0n,
        refundedBy.get(b.id) ?? 0n,
      ).netMinor,
      expenses: expensesBy.get(b.id) ?? 0n,
    };
  });
  const all = [...attendance.values()];
  const total = {
    ...totalRow(rows, 'branch', [
      'students',
      'billed',
      'collected',
      'expenses',
    ]),
    attendance: percent(
      all.reduce((sum, a) => sum + a.present, 0),
      all.reduce((sum, a) => sum + a.base, 0),
    ),
  };
  return {
    title: `Branch comparison — ${school?.name ?? 'School'} — ${month}`,
    columns: [
      { key: 'branch', header: 'Branch' },
      {
        key: 'students',
        header: `Students on ${printDate(asOf)}`,
        kind: 'int',
      },
      { key: 'attendance', header: 'Attendance %', kind: 'percent' },
      { key: 'billed', header: 'Billed', kind: 'money' },
      { key: 'collected', header: 'Collected (net of refunds)', kind: 'money' },
      { key: 'expenses', header: 'Expenses', kind: 'money' },
    ],
    rows,
    total,
  };
};
