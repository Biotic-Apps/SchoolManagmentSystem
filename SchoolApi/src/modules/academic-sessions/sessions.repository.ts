import { Injectable } from '@nestjs/common';
import type {
  AcademicSessionStatus,
  Prisma,
} from '../../generated/prisma/client';
import { toSkipTake } from '../../core/common/pagination/paginate';
import { containsInsensitive } from '../../core/common/search';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { SessionQueryDto } from './dto/session-query.dto';

const INCLUDE = {
  _count: { select: { terms: true } },
} satisfies Prisma.AcademicSessionInclude;

export type SessionRow = Prisma.AcademicSessionGetPayload<{
  include: typeof INCLUDE;
}>;

@Injectable()
export class SessionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(scope: Scope, query: SessionQueryDto) {
    const where: Prisma.AcademicSessionWhereInput = {
      AND: [
        scope.branchFilter(),
        {
          branchId: query.branchId,
          status: query.status as AcademicSessionStatus | undefined,
          name: containsInsensitive(query.search),
        },
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.academicSession.findMany({
        where,
        include: INCLUDE,
        orderBy: { startDate: 'desc' },
        ...toSkipTake(query),
      }),
      this.prisma.academicSession.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string) {
    return this.prisma.academicSession.findUnique({
      where: { id },
      include: INCLUDE,
    });
  }

  findBranch(id: string) {
    return this.prisma.branch.findUnique({
      where: { id },
      select: { id: true, schoolId: true, status: true },
    });
  }

  activeInBranch(branchId: string) {
    return this.prisma.academicSession.findFirst({
      where: { branchId, status: 'ACTIVE' },
    });
  }

  /** Another session of the branch sharing any day with `[start, end]` (audit #11). */
  overlapping(branchId: string, start: Date, end: Date, excludeId?: string) {
    return this.prisma.academicSession.findFirst({
      where: {
        branchId,
        ...(excludeId && { id: { not: excludeId } }),
        startDate: { lte: end },
        endDate: { gte: start },
      },
      select: { name: true },
    });
  }

  /**
   * Dated records of the session that `[start, end]` would leave outside it
   * (audit #11), counted per kind; kinds with none are omitted.
   */
  async recordsOutside(
    sessionId: string,
    start: Date,
    end: Date,
  ): Promise<Record<string, number>> {
    const outside = [{ lt: start }, { gt: end }];
    const [registers, diary, papers, enrollments, terms] = await Promise.all([
      this.prisma.attendanceRegister.count({
        where: { sessionId, OR: outside.map((date) => ({ date })) },
      }),
      this.prisma.diaryEntry.count({
        where: { sessionId, OR: outside.map((date) => ({ date })) },
      }),
      this.prisma.examPaper.count({
        where: { exam: { sessionId }, OR: outside.map((date) => ({ date })) },
      }),
      this.prisma.enrollment.count({
        where: { sessionId, OR: outside.map((startDate) => ({ startDate })) },
      }),
      this.prisma.term.count({
        where: {
          sessionId,
          OR: [{ startDate: { lt: start } }, { endDate: { gt: end } }],
        },
      }),
    ]);
    const counts: Record<string, number> = {
      'attendance registers': registers,
      'diary entries': diary,
      'exam papers': papers,
      enrollments,
      terms,
    };
    return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
  }

  /**
   * What still blocks closing the session (backendFlows §1.3, audit #10):
   * exams held but not published, promotion decisions not applied, and
   * students still ACTIVE in it (no promotion / leaving decision).
   */
  async closeBlockers(sessionId: string) {
    const [exams, pendingPromotions, activeEnrollments] = await Promise.all([
      this.prisma.exam.findMany({
        where: { sessionId, status: { notIn: ['DRAFT', 'PUBLISHED'] } },
        select: { name: true, status: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.promotionDecision.count({
        where: {
          fromSessionId: sessionId,
          status: { not: 'APPLIED' },
          // A decision for a student who has since left can never be applied.
          student: { enrollments: { some: { sessionId, status: 'ACTIVE' } } },
        },
      }),
      this.prisma.enrollment.count({ where: { sessionId, status: 'ACTIVE' } }),
    ]);
    return { exams, pendingPromotions, activeEnrollments };
  }

  create(
    data: Prisma.AcademicSessionUncheckedCreateInput,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    return db.academicSession.create({ data, include: INCLUDE });
  }

  update(id: string, data: Prisma.AcademicSessionUncheckedUpdateInput) {
    return this.prisma.academicSession.update({
      where: { id },
      data,
      include: INCLUDE,
    });
  }
}
