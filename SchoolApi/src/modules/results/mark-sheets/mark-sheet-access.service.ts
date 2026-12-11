import { Injectable } from '@nestjs/common';
import type { Exam } from '../../../generated/prisma/client';
import { forbiddenScope, notFound } from '../../../core/common/errors/errors';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { type Scope, subjectSectionKey } from '../../../core/rbac/scope/scope';
import { ownSubjectsOnly } from '../../diary/diary-access.service';
import { SHEET_INCLUDE, type SheetRow } from './mark-sheet.mapper';

export interface SheetContext {
  sheet: SheetRow;
  exam: Exam;
}

export interface SheetWriter extends SheetContext {
  /** Set when a supervisor enters marks for the assigned teacher (X). */
  onBehalfOfStaffId: string | null;
}

interface SheetRef {
  id: string;
  branchId: string;
  schoolId: string;
  sectionId: string;
  subjectId: string;
}

const branchOf = (sheet: SheetRef) => ({
  id: sheet.branchId,
  schoolId: sheet.schoolId,
});

/**
 * Teachers read the subject-sections they teach; managers the branch.
 *
 * Owner rule (2026-12-11): marks belong to the subject teacher. A teacher
 * writes only the (section, subject) pairs they teach; being class teacher
 * opens another subject's sheet for writing only while that subject has no
 * active subject teacher in the section, so no sheet is left without someone
 * to enter it. Principals and coordinators enter marks by proxy as before;
 * helpers keep their section-wide access.
 */
@Injectable()
export class MarkSheetAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async load(id: string): Promise<SheetContext> {
    const sheet = await this.prisma.markSheet.findUnique({
      where: { id },
      include: { ...SHEET_INCLUDE, exam: true },
    });
    if (!sheet) throw notFound('Mark sheet');
    const { exam, ...rest } = sheet;
    return { sheet: rest, exam };
  }

  canRead(
    scope: Scope,
    sheet: {
      branchId: string;
      schoolId: string;
      sectionId: string;
      subjectId: string;
    },
  ): boolean {
    if (scope.guardian) return false;
    return (
      scope.canManageBranch({ id: sheet.branchId, schoolId: sheet.schoolId }) ||
      scope.canTeach(sheet.sectionId, sheet.subjectId)
    );
  }

  async read(scope: Scope, id: string): Promise<SheetContext> {
    if (scope.guardian) throw notFound('Mark sheet');
    const context = await this.load(id);
    if (!this.canRead(scope, context.sheet)) throw forbiddenScope();
    return context;
  }

  async write(user: AuthUser, scope: Scope, id: string): Promise<SheetWriter> {
    if (scope.guardian) throw notFound('Mark sheet');
    const context = await this.load(id);
    const { sheet } = context;
    if ((await this.teaching(user, scope, [sheet])).has(sheet.id))
      return { ...context, onBehalfOfStaffId: null };
    if (this.proxies(user, scope, sheet))
      return { ...context, onBehalfOfStaffId: sheet.teacherStaffId };
    throw forbiddenScope('You do not teach this subject in this section');
  }

  async manage(scope: Scope, id: string): Promise<SheetContext> {
    if (scope.guardian) throw notFound('Mark sheet');
    const context = await this.load(id);
    scope.assertManageBranch(branchOf(context.sheet));
    return context;
  }

  /** Ids of the sheets this user may enter marks on (drives Edit / Submit). */
  async writableIds(
    user: AuthUser,
    scope: Scope,
    sheets: SheetRef[],
  ): Promise<Set<string>> {
    if (scope.guardian) return new Set();
    const ids = await this.teaching(user, scope, sheets);
    for (const sheet of sheets)
      if (this.proxies(user, scope, sheet)) ids.add(sheet.id);
    return ids;
  }

  async canWrite(
    user: AuthUser,
    scope: Scope,
    sheet: SheetRef,
  ): Promise<boolean> {
    return (await this.writableIds(user, scope, [sheet])).has(sheet.id);
  }

  private proxies(user: AuthUser, scope: Scope, sheet: SheetRef): boolean {
    return (
      user.permissions.has('teacherwork.proxy') &&
      scope.canManageBranch(branchOf(sheet))
    );
  }

  /** Sheets the user enters marks on as their own teacher (not by proxy). */
  private async teaching(
    user: AuthUser,
    scope: Scope,
    sheets: SheetRef[],
  ): Promise<Set<string>> {
    if (!ownSubjectsOnly(user, scope))
      return new Set(
        sheets
          .filter((s) => scope.canTeach(s.sectionId, s.subjectId))
          .map((s) => s.id),
      );
    const ids = new Set<string>();
    const fallback: SheetRef[] = [];
    for (const sheet of sheets) {
      if (
        scope.subjectSectionKeys.has(
          subjectSectionKey(sheet.sectionId, sheet.subjectId),
        )
      )
        ids.add(sheet.id);
      else if (scope.classSectionIds.has(sheet.sectionId)) fallback.push(sheet);
    }
    if (fallback.length === 0) return ids;
    const taught = await this.prisma.staffAssignment.findMany({
      where: {
        kind: 'SUBJECT_TEACHER',
        endedAt: null,
        OR: fallback.map((s) => ({
          sectionId: s.sectionId,
          subjectId: s.subjectId,
        })),
      },
      select: { sectionId: true, subjectId: true },
    });
    const covered = new Set(
      taught.map((a) =>
        subjectSectionKey(a.sectionId ?? '', a.subjectId ?? ''),
      ),
    );
    for (const sheet of fallback)
      if (!covered.has(subjectSectionKey(sheet.sectionId, sheet.subjectId)))
        ids.add(sheet.id);
    return ids;
  }
}
