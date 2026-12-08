import { Injectable } from '@nestjs/common';
import { invalid, notFound } from '../../../core/common/errors/errors';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { OPEN_STATUSES } from '../../finance-core/invoice-state';
import { ChallanPdf } from './challan-pdf';
import { ChallanSource } from './challan-source.service';

@Injectable()
export class FamilyChallanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly source: ChallanSource,
  ) {}

  /** Generate a combined challan PDF for all open invoices of a guardian's children. */
  async forGuardian(
    scope: Scope,
    guardianId: string,
    branchId?: string,
  ): Promise<{ buffer: Buffer; fileName: string; pages: number }> {
    const guardian = await this.prisma.guardian.findFirst({
      where: { id: guardianId, ...scope.schoolFilter() },
    });
    if (!guardian) throw notFound('Guardian');

    const links = await this.prisma.studentGuardian.findMany({
      where: { guardianId, ...scope.schoolFilter(), status: 'VERIFIED' },
      select: { studentId: true },
    });
    const studentIds = links.map((l) => l.studentId);
    if (studentIds.length === 0)
      throw invalid('Guardian has no linked students');
    // A parent may only print their own family's challan: another guardian's id must look like it does not exist.
    for (const studentId of studentIds) scope.assertGuardianStudent(studentId);

    return this.generateFamilyPdf(scope, studentIds, branchId, guardian.name);
  }

  /** Generate a combined challan PDF for specific student IDs. */
  async forStudents(
    scope: Scope,
    studentIds: string[],
    branchId?: string,
  ): Promise<{ buffer: Buffer; fileName: string; pages: number }> {
    if (studentIds.length === 0) throw invalid('No students specified');
    // Parents: only their own children (404 otherwise, security.md §2.5).
    for (const studentId of studentIds) scope.assertGuardianStudent(studentId);
    return this.generateFamilyPdf(scope, studentIds, branchId, 'family');
  }

  private async generateFamilyPdf(
    scope: Scope,
    studentIds: string[],
    branchId: string | undefined,
    label: string,
  ): Promise<{ buffer: Buffer; fileName: string; pages: number }> {
    const invoices = await this.prisma.invoice.findMany({
      where: {
        studentId: { in: studentIds },
        ...(branchId ? { branchId } : {}),
        status: { in: OPEN_STATUSES },
        // Parents: the students were checked against their verified links above
        // (their scope has no managed schools/branches, so branchFilter would match nothing).
        // Staff: only invoices of schools/branches in their scope.
        ...(scope.guardian ? {} : scope.branchFilter()),
      },
      select: { id: true, branchId: true },
      orderBy: [{ studentId: 'asc' }, { dueDate: 'asc' }],
    });
    if (invoices.length === 0)
      throw invalid('No open invoices found for these students');

    // One header (school, bank account) per branch, in invoice order.
    const byBranch = new Map<string, string[]>();
    for (const invoice of invoices) {
      const ids = byBranch.get(invoice.branchId) ?? [];
      ids.push(invoice.id);
      byBranch.set(invoice.branchId, ids);
    }
    const pdf = new ChallanPdf();
    for (const [invoiceBranchId, ids] of byBranch) {
      const school = await this.source.school(invoiceBranchId);
      const views = await this.source.views(ids, school);
      for (const view of views) await pdf.add(view);
    }
    const buffer = await pdf.toBuffer();
    const safeName = label.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    return {
      buffer,
      fileName: `family-challan-${safeName}.pdf`,
      pages: pdf.pages,
    };
  }
}
