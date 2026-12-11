import { Injectable } from '@nestjs/common';
import type { Prisma, Section } from '../../generated/prisma/client';
import { forbiddenScope, notFound } from '../../core/common/errors/errors';
import type { IdNameDto } from '../../core/common/dto/id-name.dto';
import type { AuthUser } from '../../core/common/types/auth-user';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RoleKey } from '../../core/rbac/role-key.enum';
import { type Scope, subjectSectionKey } from '../../core/rbac/scope/scope';

export interface DiaryActor {
  section: Section;
  helper: boolean;
  /** Subject teacher the supervisor writes for (proxy). */
  onBehalfOfStaffId: string | null;
}

/**
 * Owner rule (2026-12-11): a teacher's diary belongs to the subject they
 * teach. A teacher reads and writes only the subjects they teach in a section
 * (plus entries they wrote themselves); the class-teacher assignment does not
 * open the other subjects. Principals and coordinators see every teacher's
 * diary of their branch/school; parents see the published diary of their
 * children's sections. Helpers keep drafting for their whole section.
 */
export function ownSubjectsOnly(user: AuthUser, scope: Scope): boolean {
  return (
    scope.sectionLimited &&
    !scope.guardian &&
    user.activeRole === String(RoleKey.TEACHER)
  );
}

/** Subject teacher / helper of the section, or a proxy (X). */
@Injectable()
export class DiaryAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async writer(
    user: AuthUser,
    scope: Scope,
    sectionId: string,
    subjectId: string,
  ): Promise<DiaryActor> {
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
    });
    if (!section || scope.guardian) throw notFound('Section');
    const helper = user.activeRole === String(RoleKey.HELPER);
    const teaches = ownSubjectsOnly(user, scope)
      ? scope.subjectSectionKeys.has(subjectSectionKey(sectionId, subjectId))
      : scope.canTeach(sectionId, subjectId);
    if (teaches) return { section, helper, onBehalfOfStaffId: null };
    if (
      user.permissions.has('teacherwork.proxy') &&
      scope.canManageBranch({
        id: section.branchId,
        schoolId: section.schoolId,
      })
    ) {
      const teacher = await this.prisma.staffAssignment.findFirst({
        where: { sectionId, subjectId, kind: 'SUBJECT_TEACHER', endedAt: null },
        orderBy: { isSubstitute: 'asc' },
      });
      return { section, helper, onBehalfOfStaffId: teacher?.staffId ?? null };
    }
    throw forbiddenScope('You do not teach this subject in this section');
  }

  /** Extra row filter for teachers: their subjects, or entries they wrote. */
  readFilter(user: AuthUser, scope: Scope): Prisma.DiaryEntryWhereInput {
    if (!ownSubjectsOnly(user, scope)) return {};
    const pairs = [...scope.subjectSectionKeys].map((key) => {
      const [sectionId, subjectId] = key.split(':');
      return { sectionId, subjectId };
    });
    return { OR: [...pairs, { authorId: user.id }] };
  }

  /** Subjects of the section this user may write a diary entry for. */
  async writableSubjects(
    user: AuthUser,
    scope: Scope,
    sectionId: string,
  ): Promise<IdNameDto[]> {
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
      select: { id: true, branchId: true, schoolId: true, classId: true },
    });
    if (!section || scope.guardian) throw notFound('Section');
    scope.assertReadSection(section, 'Section');
    const links = await this.prisma.classSubject.findMany({
      where: {
        classId: section.classId,
        status: 'ACTIVE',
        subject: { status: 'ACTIVE' },
      },
      select: { subject: { select: { id: true, name: true } } },
      orderBy: [{ sortOrder: 'asc' }, { subject: { name: 'asc' } }],
    });
    const subjects = links.map((link) => link.subject);
    const manages =
      user.permissions.has('teacherwork.proxy') &&
      scope.canManageBranch({
        id: section.branchId,
        schoolId: section.schoolId,
      });
    if (manages) return subjects;
    const own = ownSubjectsOnly(user, scope);
    return subjects.filter((subject) =>
      own
        ? scope.subjectSectionKeys.has(subjectSectionKey(sectionId, subject.id))
        : scope.canTeach(sectionId, subject.id),
    );
  }
}
