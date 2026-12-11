import { parseDate } from '../../core/common/dates';
import type { LeaveRequest, Prisma } from '../../generated/prisma/client';
import type { WorkingDayService } from '../school-day/working-day.service';
import { LeaveAutofill } from './leave-autofill';

const d = parseDate;
const leave = {
  id: 'leave-1',
  schoolId: 's1',
  branchId: 'b1',
  staffId: 'staff-1',
  studentId: null,
  fromDate: d('2026-11-30'),
  toDate: d('2026-12-02'),
} as unknown as LeaveRequest;

function setup(runStatus: Record<string, string>, checkedIn: Date[] = []) {
  const workingDays = {
    between: jest
      .fn()
      .mockResolvedValue([d('2026-11-30'), d('2026-12-01'), d('2026-12-02')]),
  } as unknown as WorkingDayService;
  const tx = {
    payrollRun: {
      findUnique: jest.fn(
        ({ where }: { where: { branchId_month: { month: string } } }) => {
          const status = runStatus[where.branchId_month.month];
          return Promise.resolve(status ? { status } : null);
        },
      ),
    },
    staffAttendance: {
      findMany: jest
        .fn()
        .mockResolvedValue(
          checkedIn.map((date) => ({ date, checkIn: '07:45' })),
        ),
      upsert: jest.fn().mockResolvedValue({}),
    },
  };
  return {
    tx,
    run: () =>
      new LeaveAutofill(workingDays).apply(
        leave,
        tx as unknown as Prisma.TransactionClient,
        'principal',
      ),
  };
}

describe('LeaveAutofill staff leave (audit #9)', () => {
  it('refuses to change a month whose payroll is finalised', async () => {
    const { tx, run } = setup({ '2026-11': 'APPROVED' });
    await expect(run()).rejects.toThrow('Payroll for Nov 2026 is approved');
    expect(tx.staffAttendance.upsert).not.toHaveBeenCalled();
  });

  it('fills open months and leaves checked-in days alone', async () => {
    const { tx, run } = setup({ '2026-11': 'CALCULATED' }, [d('2026-12-01')]);
    await run();
    const dates = tx.staffAttendance.upsert.mock.calls.map(
      ([arg]: [{ where: { staffId_date: { date: Date } } }]) =>
        arg.where.staffId_date.date,
    );
    expect(dates).toEqual([d('2026-11-30'), d('2026-12-02')]);
  });
});
