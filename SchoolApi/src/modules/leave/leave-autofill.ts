import { Injectable } from '@nestjs/common';
import type { LeaveRequest, Prisma } from '../../generated/prisma/client';
import { WorkingDayService } from '../school-day/working-day.service';
import { assertPayrollOpen } from '../staff-attendance/staff-entry-rules';
import { daysToFill, monthsOf } from './leave-rules';

/** Approved leave fills LEAVE into attendance for those dates (flows §7.3). */
@Injectable()
export class LeaveAutofill {
  constructor(private readonly workingDays: WorkingDayService) {}

  async apply(
    leave: LeaveRequest,
    tx: Prisma.TransactionClient,
    markedById: string | null,
  ): Promise<void> {
    if (leave.studentId) {
      await tx.attendanceEntry.updateMany({
        where: {
          studentId: leave.studentId,
          register: {
            date: { gte: leave.fromDate, lte: leave.toDate },
            status: { in: ['DRAFT', 'SUBMITTED', 'PENDING_REVIEW'] },
          },
        },
        data: { status: 'LEAVE' },
      });
      return;
    }
    if (!leave.staffId) return;
    const days = await this.workingDays.between(
      leave.branchId,
      leave.fromDate,
      leave.toDate,
    );
    // Audit #9: a month whose payroll is approved/paid/closed is frozen, so
    // the approval fails (423) instead of changing attendance behind it.
    for (const month of monthsOf(days)) {
      const run = await tx.payrollRun.findUnique({
        where: { branchId_month: { branchId: leave.branchId, month } },
        select: { status: true },
      });
      assertPayrollOpen(new Date(`${month}-01T00:00:00Z`), run);
    }
    const existing = await tx.staffAttendance.findMany({
      where: {
        staffId: leave.staffId,
        date: { gte: leave.fromDate, lte: leave.toDate },
      },
      select: { date: true, checkIn: true },
    });
    for (const date of daysToFill(days, existing)) {
      await tx.staffAttendance.upsert({
        where: { staffId_date: { staffId: leave.staffId, date } },
        create: {
          schoolId: leave.schoolId,
          branchId: leave.branchId,
          staffId: leave.staffId,
          date,
          status: 'LEAVE',
          remark: 'Approved leave',
          markedById,
        },
        update: { status: 'LEAVE', remark: 'Approved leave', markedById },
      });
    }
  }
}
