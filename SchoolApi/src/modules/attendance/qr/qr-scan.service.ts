import { Injectable } from '@nestjs/common';
import type {
  QrResolvedType,
  QrScanResult,
} from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { UrlSigner } from '../../../core/files/url-signer';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { Scope } from '../../../core/rbac/scope/scope';
import { today } from '../../../core/common/week';
import { formatDate } from '../../../core/common/dates';
import { AppError } from '../../../core/common/errors/app-error';
import { forbidden, invalid } from '../../../core/common/errors/errors';
import { schoolTime } from '../../../core/common/school-time';
import { SchoolPeopleService } from '../../school-day/school-people.service';
import { WorkingDayService } from '../../school-day/working-day.service';
import { assertPayrollOpen } from '../../staff-attendance/staff-entry-rules';
import { RegistersService } from '../registers.service';
import { fullName } from '../../students/student.mapper';
import { currentEnrollment } from '../../students/student-scope';
import type {
  QrScanInputDto,
  QrScanLogDto,
  QrScanResultDto,
} from './qr-scan.dto';

/** Minutes after opening before a scanned-in pupil counts as late. */
export const LATE_GRACE_MINUTES = 15;

const addMinutes = (hhmm: string, minutes: number): string => {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

@Injectable()
export class QrScanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly signer: UrlSigner,
    private readonly audit: AuditService,
    private readonly registers: RegistersService,
    private readonly people: SchoolPeopleService,
    private readonly workingDays: WorkingDayService,
  ) {}

  async scan(
    user: AuthUser,
    scope: Scope,
    dto: QrScanInputDto,
  ): Promise<QrScanResultDto> {
    const schoolIds = scope.global ? null : [...scope.memberSchoolIds];
    const now = new Date();
    const dateToday = today();

    // Try to find as student first
    const student = await this.prisma.student.findFirst({
      where: {
        id: dto.publicId,
        status: 'ACTIVE',
        ...(schoolIds ? { schoolId: { in: schoolIds } } : {}),
      },
      include: {
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            section: {
              select: {
                id: true,
                branchId: true,
                schoolClass: { select: { name: true } },
                name: true,
              },
            },
          },
          orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });

    if (student) {
      const enrollment = currentEnrollment(student.enrollments);
      const classLabel = enrollment
        ? `${enrollment.section.schoolClass.name} - ${enrollment.section.name}`
        : null;

      // Check if already marked today
      const existingEntry = await this.prisma.attendanceEntry.findFirst({
        where: {
          studentId: student.id,
          register: { date: dateToday },
        },
      });

      let result: QrScanResult;
      if (existingEntry) {
        result = 'ALREADY_MARKED';
      } else {
        // Security (audit H3): go through the normal register save, so the writer
        // check (class teacher / managed proxy), session, working day and the
        // register state (submitted / locked) all apply exactly as on the register.
        if (enrollment) {
          const target = {
            schoolId: student.schoolId,
            publicId: dto.publicId,
            resolvedType: 'STUDENT' as const,
            resolvedId: student.id,
          };
          await this.loggingRefusal(user.id, target, async () => {
            const status = await this.arrivalStatus(
              enrollment.section.branchId,
              now,
            );
            return this.registers.save(user, scope, {
              sectionId: enrollment.sectionId,
              date: formatDate(dateToday),
              entries: [{ studentId: student.id, status }],
            });
          });
          result = 'MARKED';
        } else {
          result = 'NOT_FOUND';
        }
      }

      await this.logScan(
        student.schoolId,
        user.id,
        dto.publicId,
        'STUDENT',
        student.id,
        result,
      );

      this.audit.stage({
        action: 'attendance.qr_scan',
        entityType: 'QrScanLog',
        entityId: student.id,
        schoolId: student.schoolId,
        branchId: enrollment?.section.branchId ?? null,
        after: { resolvedType: 'STUDENT', result },
      });

      return {
        result,
        resolvedType: 'STUDENT',
        name: fullName(student),
        photoUrl: student.photoFileId
          ? this.signer.sign(student.photoFileId).url
          : null,
        classLabel,
        designation: null,
        admissionNo: student.admissionNo,
        employeeNo: null,
        timestamp: now.toISOString(),
      };
    }

    // Try staff
    const staff = await this.prisma.staff.findFirst({
      where: {
        id: dto.publicId,
        status: 'ACTIVE',
        ...(schoolIds ? { schoolId: { in: schoolIds } } : {}),
      },
    });

    if (staff) {
      const target = {
        schoolId: staff.schoolId,
        publicId: dto.publicId,
        resolvedType: 'STAFF' as const,
        resolvedId: staff.id,
      };
      const result = await this.loggingRefusal(user.id, target, () =>
        this.markStaff(user, scope, staff, dto.type, now, dateToday),
      );

      await this.logScan(
        staff.schoolId,
        user.id,
        dto.publicId,
        'STAFF',
        staff.id,
        result,
      );

      this.audit.stage({
        action: 'attendance.qr_scan',
        entityType: 'QrScanLog',
        entityId: staff.id,
        schoolId: staff.schoolId,
        branchId: staff.branchId,
        after: { resolvedType: 'STAFF', result },
      });

      return {
        result,
        resolvedType: 'STAFF',
        name: staff.name,
        photoUrl: staff.photoFileId
          ? this.signer.sign(staff.photoFileId).url
          : null,
        classLabel: null,
        designation: staff.designation,
        admissionNo: null,
        employeeNo: staff.employeeNo,
        timestamp: now.toISOString(),
      };
    }

    // Not found — log with the first school in scope
    const fallbackSchoolId = schoolIds?.[0] ?? null;
    if (fallbackSchoolId) {
      await this.logScan(
        fallbackSchoolId,
        user.id,
        dto.publicId,
        null,
        null,
        'NOT_FOUND',
      );
    }

    return {
      result: 'NOT_FOUND',
      resolvedType: null,
      name: null,
      photoUrl: null,
      classLabel: null,
      designation: null,
      admissionNo: null,
      employeeNo: null,
      timestamp: now.toISOString(),
    };
  }

  async recentLogs(
    user: AuthUser,
    scope: Scope,
    limit = 20,
  ): Promise<QrScanLogDto[]> {
    // Security (audit H4): parents never see scan logs; staff see their own scans,
    // school-level managers see the whole school's, branch managers the scans
    // made by staff assigned to their branches.
    if (scope.guardian) return [];
    const branchIds = [...scope.branchIds];
    const logs = await this.prisma.qrScanLog.findMany({
      where: scope.global
        ? {}
        : {
            OR: [
              { scannedById: user.id },
              { schoolId: { in: [...scope.schoolIds] } },
              ...(branchIds.length
                ? [
                    {
                      scannedBy: {
                        roleAssignments: {
                          some: { branchId: { in: branchIds } },
                        },
                      },
                    },
                  ]
                : []),
            ],
          },
      orderBy: { scannedAt: 'desc' },
      take: limit,
    });

    // Resolve names in bulk
    const studentIds = logs
      .filter((l) => l.resolvedType === 'STUDENT' && l.resolvedId)
      .map((l) => l.resolvedId!);
    const staffIds = logs
      .filter((l) => l.resolvedType === 'STAFF' && l.resolvedId)
      .map((l) => l.resolvedId!);

    const [students, staffList] = await Promise.all([
      studentIds.length
        ? this.prisma.student.findMany({
            where: { id: { in: studentIds } },
            select: { id: true, firstName: true, lastName: true },
          })
        : [],
      staffIds.length
        ? this.prisma.staff.findMany({
            where: { id: { in: staffIds } },
            select: { id: true, name: true },
          })
        : [],
    ]);

    const nameMap = new Map<string, string>();
    for (const s of students) nameMap.set(s.id, fullName(s));
    for (const s of staffList) nameMap.set(s.id, s.name);

    return logs.map((log) => ({
      id: log.id,
      publicId: log.publicId,
      resolvedType: log.resolvedType,
      resolvedName: log.resolvedId
        ? (nameMap.get(log.resolvedId) ?? null)
        : null,
      result: log.result,
      reason: log.reason,
      scannedAt: log.scannedAt.toISOString(),
    }));
  }

  /** Staff check-in/out with the staff register's rules; returns the scan result. */
  private async markStaff(
    user: AuthUser,
    scope: Scope,
    staff: {
      id: string;
      schoolId: string;
      branchId: string;
      name: string;
      joinDate: Date;
    },
    type: 'IN' | 'OUT',
    now: Date,
    dateToday: Date,
  ): Promise<'MARKED' | 'ALREADY_MARKED'> {
    // Security (audit H3): the same rules as the staff register (PUT /staff-attendance):
    // attendance.approve on a managed branch, never one's own row, working day,
    // not before joining, and not in a month whose payroll is finalised.
    if (!user.permissions.has('attendance.approve'))
      throw forbidden('You cannot mark staff attendance');
    scope.assertManageBranch({
      id: staff.branchId,
      schoolId: staff.schoolId,
    });
    const own = await this.people.staffOfUser(user.id);
    if (own?.id === staff.id)
      throw forbidden('You cannot mark your own attendance');
    if (dateToday < staff.joinDate)
      throw invalid(`${staff.name} has not joined yet`);
    await this.workingDays.assertWorkingDay(staff.branchId, dateToday);
    const payrollRun = await this.prisma.payrollRun.findUnique({
      where: {
        branchId_month: {
          branchId: staff.branchId,
          month: formatDate(dateToday).slice(0, 7),
        },
      },
      select: { status: true },
    });
    assertPayrollOpen(dateToday, payrollRun);

    // Check if already marked today
    const existingStaffAtt = await this.prisma.staffAttendance.findFirst({
      where: {
        staffId: staff.id,
        date: dateToday,
      },
    });

    let result: 'MARKED' | 'ALREADY_MARKED';
    if (existingStaffAtt) {
      if (type === 'OUT' && !existingStaffAtt.checkOut) {
        // Mark check-out time
        const checkOutTime = schoolTime(now);
        await this.prisma.staffAttendance.update({
          where: { id: existingStaffAtt.id },
          data: { checkOut: checkOutTime },
        });
        result = 'MARKED';
      } else {
        result = 'ALREADY_MARKED';
      }
    } else {
      const checkInTime = schoolTime(now);
      await this.prisma.staffAttendance.create({
        data: {
          schoolId: staff.schoolId,
          branchId: staff.branchId,
          staffId: staff.id,
          date: dateToday,
          status: 'PRESENT',
          checkIn: checkInTime,
          markedById: user.id,
        },
      });
      result = 'MARKED';
    }
    return result;
  }

  /**
   * Live QA: a scan at 17:14 marked a pupil PRESENT. After the students' day
   * ends a scan is refused; more than {@link LATE_GRACE_MINUTES} after it
   * opens the pupil is marked LATE. Branches without timings keep PRESENT.
   */
  private async arrivalStatus(
    branchId: string,
    now: Date,
  ): Promise<'PRESENT' | 'LATE'> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { timings: true },
    });
    const timings = branch?.timings as {
      opensAt?: string;
      closesAt?: string;
    } | null;
    if (!timings?.opensAt || !timings.closesAt) return 'PRESENT';
    const time = schoolTime(now);
    if (time >= timings.closesAt)
      throw invalid(
        `The school day has ended (closes at ${timings.closesAt}); mark attendance on the register instead`,
      );
    return time > addMinutes(timings.opensAt, LATE_GRACE_MINUTES)
      ? 'LATE'
      : 'PRESENT';
  }

  /**
   * Runs a marking step; a refusal (no access, register locked, holiday,
   * payroll closed...) is still written to the scan log as REFUSED with its
   * reason before the error goes back to the scanner.
   */
  private async loggingRefusal<T>(
    scannedById: string,
    target: {
      schoolId: string;
      publicId: string;
      resolvedType: QrResolvedType;
      resolvedId: string;
    },
    work: () => Promise<T>,
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (
        error instanceof AppError &&
        error.status >= 400 &&
        error.status < 500
      ) {
        await this.logScan(
          target.schoolId,
          scannedById,
          target.publicId,
          target.resolvedType,
          target.resolvedId,
          'REFUSED',
          error.message,
        ).catch(() => undefined);
      }
      throw error;
    }
  }

  private async logScan(
    schoolId: string,
    scannedById: string,
    publicId: string,
    resolvedType: QrResolvedType | null,
    resolvedId: string | null,
    result: QrScanResult,
    reason: string | null = null,
  ) {
    await this.prisma.qrScanLog.create({
      data: {
        schoolId,
        scannedById,
        publicId,
        resolvedType,
        resolvedId,
        result,
        reason: reason?.slice(0, 200) ?? null,
      },
    });
  }
}
