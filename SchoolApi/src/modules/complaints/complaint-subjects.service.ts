import { Injectable } from '@nestjs/common';
import { invalid } from '../../core/common/errors/errors';
import type { AuthUser } from '../../core/common/types/auth-user';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RoleKey } from '../../core/rbac/role-key.enum';
import type { Scope } from '../../core/rbac/scope/scope';
import { SchoolPeopleService } from '../school-day/school-people.service';
import {
  StudentPlacementService,
  type StudentPlacement,
} from '../school-day/student-placement.service';
import { ComplaintOriginService } from './complaint-origin.service';
import type { ComplaintSubjectDto } from './dto/complaint-subject.dto';

const CLASS_TEACHER = 'Class teacher';
const PRINCIPAL = 'Principal';
const COORDINATOR = 'Coordinator';

interface Entry {
  name: string;
  roles: string[];
}

/**
 * Staff a complaint can be *about* (backendFlows §12: never routed to them).
 * Parents see only the people around their children — section teachers, the
 * branch coordinators and principal; staff see the active staff of their
 * branch (or of the student's branch). Only user id, name and role leave here.
 */
@Injectable()
export class ComplaintSubjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly placements: StudentPlacementService,
    private readonly origins: ComplaintOriginService,
    private readonly people: SchoolPeopleService,
  ) {}

  async list(
    user: AuthUser,
    scope: Scope,
    studentId?: string,
  ): Promise<ComplaintSubjectDto[]> {
    const people = new Map<string, Entry>();
    const add = (
      userId: string | null | undefined,
      name: string,
      role: string,
    ) => {
      if (!userId || userId === user.id) return;
      const entry = people.get(userId) ?? { name, roles: [] };
      if (role && !entry.roles.includes(role)) entry.roles.push(role);
      people.set(userId, entry);
    };

    if (scope.guardian) {
      const placements = await this.guardianPlacements(scope, studentId);
      await this.addSectionTeachers(placements, add);
      const branchIds = [...new Set(placements.map((p) => p.branchId))];
      for (const branchId of branchIds) await this.addLeaders(branchId, add);
    } else {
      const placement = studentId
        ? await this.placements.read(scope, studentId)
        : null;
      const origin = placement ?? (await this.origins.resolve(user, scope));
      const staff = await this.prisma.staff.findMany({
        where: {
          schoolId: origin.schoolId,
          ...(origin.branchId ? { branchId: origin.branchId } : {}),
          status: 'ACTIVE',
          userId: { not: null },
          user: { status: 'ACTIVE' },
        },
        select: { userId: true, name: true, designation: true },
        orderBy: { name: 'asc' },
        take: 1000,
      });
      for (const s of staff) add(s.userId, s.name, s.designation);
      if (origin.branchId) await this.addLeaders(origin.branchId, add);
    }

    return [...people]
      .map(([userId, e]) => ({
        userId,
        name: e.name,
        role: e.roles.join(', '),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** `againstUserId` must be one of the people the filer could pick. */
  async assertAllowed(
    user: AuthUser,
    scope: Scope,
    againstUserId: string,
    studentId?: string,
  ): Promise<void> {
    const allowed = await this.list(user, scope, studentId);
    if (!allowed.some((p) => p.userId === againstUserId))
      throw invalid(
        'The person a complaint is about must be staff of the school involved',
      );
  }

  private async guardianPlacements(
    scope: Scope,
    studentId?: string,
  ): Promise<StudentPlacement[]> {
    if (studentId) return [await this.placements.read(scope, studentId)];
    const rows = await Promise.all(
      [...scope.studentIds].map((id) => this.placements.find(id)),
    );
    return rows.filter((p): p is StudentPlacement => !!p);
  }

  private async addSectionTeachers(
    placements: StudentPlacement[],
    add: (userId: string | null, name: string, role: string) => void,
  ): Promise<void> {
    if (placements.length === 0) return;
    const sectionIds = [...new Set(placements.map((p) => p.sectionId))];
    const [sections, assignments, periods] = await Promise.all([
      this.prisma.section.findMany({
        where: { id: { in: sectionIds } },
        select: { classTeacher: { select: { userId: true, name: true } } },
      }),
      this.prisma.staffAssignment.findMany({
        where: {
          sectionId: { in: sectionIds },
          endedAt: null,
          kind: { in: ['CLASS_TEACHER', 'SUBJECT_TEACHER'] },
        },
        select: {
          kind: true,
          staff: { select: { userId: true, name: true } },
          subject: { select: { name: true } },
        },
      }),
      this.prisma.timetableSlot.findMany({
        where: {
          published: true,
          timetable: {
            OR: placements.map((p) => ({
              sectionId: p.sectionId,
              sessionId: p.sessionId,
            })),
          },
        },
        select: {
          staff: { select: { userId: true, name: true } },
          subject: { select: { name: true } },
        },
      }),
    ]);
    for (const s of sections)
      if (s.classTeacher)
        add(s.classTeacher.userId, s.classTeacher.name, CLASS_TEACHER);
    for (const a of assignments)
      add(
        a.staff.userId,
        a.staff.name,
        a.kind === 'CLASS_TEACHER'
          ? CLASS_TEACHER
          : (a.subject?.name ?? 'Teacher'),
      );
    for (const p of periods)
      if (p.staff) add(p.staff.userId, p.staff.name, p.subject.name);
  }

  private async addLeaders(
    branchId: string,
    add: (userId: string | null, name: string, role: string) => void,
  ): Promise<void> {
    const [principal, coordinators] = await Promise.all([
      this.people.principalOf(branchId),
      this.people.roleHolders(branchId, RoleKey.COORDINATOR),
    ]);
    const ids = [principal, ...coordinators].filter((id): id is string => !!id);
    if (ids.length === 0) return;
    const names = await this.people.names(ids);
    if (principal) add(principal, names.get(principal) ?? PRINCIPAL, PRINCIPAL);
    for (const id of coordinators)
      add(id, names.get(id) ?? COORDINATOR, COORDINATOR);
  }
}
