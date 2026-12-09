import { Injectable, Logger } from '@nestjs/common';
import type { Concession } from '../../../generated/prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { periodOf } from '../../finance-core/period';
import { parseSnapshot, type PlanSnapshot } from '../shared/plan-snapshot';
import type { BillingCalendar } from './due-lines';

export interface GenerateInvoicesInput {
  branchId: string;
  sessionId: string;
  period: string;
  classIds?: string[] | null;
  actorId: string | null;
}

export interface BillablePlan {
  id: string;
  snapshot: PlanSnapshot;
}

export interface Billable {
  studentId: string;
  schoolId: string;
  sectionId: string;
  classId: string;
}

/** Reads everything one generation run needs, in bulk. */
@Injectable()
export class GenerationContextService {
  private readonly logger = new Logger(GenerationContextService.name);

  constructor(private readonly prisma: PrismaService) {}

  async calendar(sessionId: string): Promise<BillingCalendar> {
    const session = await this.prisma.academicSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: { terms: { select: { startDate: true } } },
    });
    return {
      sessionStart: periodOf(session.startDate),
      termStarts: session.terms.map((t) => periodOf(t.startDate)),
    };
  }

  /** The most recently approved plan per class (its approved snapshot). */
  async plans(
    input: GenerateInvoicesInput,
  ): Promise<Map<string, BillablePlan>> {
    const rows = await this.prisma.feePlan.findMany({
      where: {
        branchId: input.branchId,
        sessionId: input.sessionId,
        status: { not: 'ARCHIVED' },
        approvedAt: { not: null },
        ...(input.classIds?.length ? { classId: { in: input.classIds } } : {}),
      },
      orderBy: { approvedAt: 'desc' },
    });
    const plans = new Map<string, BillablePlan>();
    for (const row of rows) {
      const snapshot = parseSnapshot(row.approvedSnapshot);
      if (!snapshot) continue;
      if (plans.has(row.classId)) {
        // Legacy data from before one-plan-per-class (audit F-08): make the
        // ignored plan visible in the logs instead of dropping it silently.
        this.logger.warn(
          `Class ${row.classId} has more than one approved fee plan; "${row.name}" is not billed`,
        );
        continue;
      }
      plans.set(row.classId, { id: row.id, snapshot });
    }
    return plans;
  }

  async enrollments(input: GenerateInvoicesInput): Promise<Billable[]> {
    const rows = await this.prisma.enrollment.findMany({
      where: {
        branchId: input.branchId,
        sessionId: input.sessionId,
        status: 'ACTIVE',
        ...(input.classIds?.length
          ? { section: { classId: { in: input.classIds } } }
          : {}),
      },
      select: {
        studentId: true,
        schoolId: true,
        sectionId: true,
        section: { select: { classId: true } },
      },
    });
    return rows.map((r) => ({
      studentId: r.studentId,
      schoolId: r.schoolId,
      sectionId: r.sectionId,
      classId: r.section.classId,
    }));
  }

  /** Students that already have a live generated invoice for the period. */
  async alreadyInvoiced(
    studentIds: string[],
    period: string,
  ): Promise<Set<string>> {
    const rows = await this.prisma.invoice.findMany({
      where: {
        studentId: { in: studentIds },
        period,
        source: 'GENERATED',
        status: { not: 'CANCELLED' },
      },
      select: { studentId: true },
    });
    return new Set(rows.map((r) => r.studentId));
  }

  async concessions(
    studentIds: string[],
    period: string,
  ): Promise<Map<string, Concession[]>> {
    const rows = await this.prisma.concession.findMany({
      where: {
        studentId: { in: studentIds },
        status: 'APPROVED',
        fromPeriod: { lte: period },
        OR: [{ toPeriod: null }, { toPeriod: { gte: period } }],
      },
      orderBy: { createdAt: 'asc' },
    });
    const map = new Map<string, Concession[]>();
    for (const row of rows) {
      map.set(row.studentId, [...(map.get(row.studentId) ?? []), row]);
    }
    return map;
  }

  /** `studentId:feeHeadId` of ONCE heads already billed in the session. */
  async onceBilled(
    studentIds: string[],
    sessionId: string,
    feeHeadIds: string[],
  ): Promise<Set<string>> {
    if (feeHeadIds.length === 0) return new Set();
    const rows = await this.prisma.invoiceLine.findMany({
      where: {
        feeHeadId: { in: feeHeadIds },
        invoice: {
          studentId: { in: studentIds },
          sessionId,
          status: { not: 'CANCELLED' },
        },
      },
      select: { feeHeadId: true, invoice: { select: { studentId: true } } },
    });
    return new Set(rows.map((r) => `${r.invoice.studentId}:${r.feeHeadId}`));
  }

  /** Active sibling discount rules for a school. */
  async siblingDiscountRules(
    schoolId: string,
  ): Promise<{ childIndex: number; percentOff: number }[]> {
    return this.prisma.siblingDiscount.findMany({
      where: { schoolId, status: 'ACTIVE' },
      select: { childIndex: true, percentOff: true },
      orderBy: { childIndex: 'asc' },
    });
  }

  /**
   * Maps each student to their 1-based child index among their siblings in
   * the school (active children of the same verified guardian, oldest
   * admission first). Siblings that are not being invoiced in this run still
   * count, so a re-run or a single-class run gives the same index.
   */
  async siblingIndices(
    schoolId: string,
    studentIds: string[],
  ): Promise<Map<string, number>> {
    if (studentIds.length === 0) return new Map();
    const own = await this.prisma.studentGuardian.findMany({
      where: { studentId: { in: studentIds }, schoolId, status: 'VERIFIED' },
      select: { guardianId: true },
    });
    const guardianIds = [...new Set(own.map((l) => l.guardianId))];
    const links =
      guardianIds.length > 0
        ? await this.prisma.studentGuardian.findMany({
            where: {
              guardianId: { in: guardianIds },
              schoolId,
              status: 'VERIFIED',
            },
            select: { studentId: true, guardianId: true },
          })
        : [];
    const children = await this.prisma.student.findMany({
      where: {
        id: { in: [...new Set(links.map((l) => l.studentId))] },
        schoolId,
        status: 'ACTIVE',
      },
      select: { id: true, admissionDate: true },
    });
    return siblingIndexMap(studentIds, links, children);
  }

  async headNames(ids: string[]): Promise<Map<string, string>> {
    const rows = await this.prisma.feeHead.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(rows.map((r) => [r.id, r.name]));
  }
}

/**
 * Pure part of {@link GenerationContextService.siblingIndices}: groups active
 * children by guardian and numbers each child within its largest group by
 * admission date (then id, so ties are stable). Students with no sibling get 1.
 */
export function siblingIndexMap(
  studentIds: string[],
  links: { studentId: string; guardianId: string }[],
  children: { id: string; admissionDate: Date | null }[],
): Map<string, number> {
  const active = new Map(children.map((c) => [c.id, c]));
  const byGuardian = new Map<string, Set<string>>();
  for (const link of links) {
    if (!active.has(link.studentId)) continue;
    const set = byGuardian.get(link.guardianId) ?? new Set<string>();
    set.add(link.studentId);
    byGuardian.set(link.guardianId, set);
  }
  const largest = new Map<string, Set<string>>();
  for (const group of byGuardian.values()) {
    if (group.size < 2) continue;
    for (const id of group) {
      const current = largest.get(id);
      if (!current || group.size > current.size) largest.set(id, group);
    }
  }
  const time = (id: string) =>
    active.get(id)?.admissionDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const indices = new Map<string, number>();
  for (const id of studentIds) {
    const group = largest.get(id);
    if (!group) {
      indices.set(id, 1);
      continue;
    }
    const ordered = [...group].sort(
      (a, b) => time(a) - time(b) || a.localeCompare(b),
    );
    indices.set(id, ordered.indexOf(id) + 1);
  }
  return indices;
}
