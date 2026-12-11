import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { toSkipTake } from '../../core/common/pagination/paginate';
import { containsInsensitive } from '../../core/common/search';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RoleKey } from '../../core/rbac/role-key.enum';
import type { Scope } from '../../core/rbac/scope/scope';
import { activeAssignmentWhere } from './active-assignment-where';
import type { UserQueryDto } from './dto/user-query.dto';

/** Built per query: the active-assignment filter depends on the current time. */
const userInclude = () =>
  ({
    roleAssignments: {
      where: activeAssignmentWhere(),
      include: {
        role: { select: { key: true, name: true } },
        school: { select: { name: true } },
        branch: { select: { name: true } },
      },
      orderBy: { createdAt: 'asc' },
    },
  }) satisfies Prisma.UserInclude;

export type UserRow = Prisma.UserGetPayload<{
  include: ReturnType<typeof userInclude>;
}>;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Principals see staff of their branches, never Super Admins or principals. */
  visibleWhere(scope: Scope): Prisma.UserWhereInput {
    if (scope.global) return {};
    const active = activeAssignmentWhere();
    const inScope: Prisma.RoleAssignmentWhereInput = {
      OR: [
        { schoolId: { in: [...scope.schoolIds] } },
        { branchId: { in: [...scope.branchIds] } },
      ],
    };
    // Null-safe complement of inScope (SQL NOT on a NULL column would drop the row).
    const outOfScope: Prisma.RoleAssignmentWhereInput = {
      AND: [
        {
          OR: [
            { schoolId: null },
            { schoolId: { notIn: [...scope.schoolIds] } },
          ],
        },
        {
          OR: [
            { branchId: null },
            { branchId: { notIn: [...scope.branchIds] } },
          ],
        },
        // A parent login in the caller's own school (school-wide, no branch) is
        // not "elsewhere": a branch teacher who is also a parent there stays visible.
        {
          NOT: {
            AND: [
              { role: { key: RoleKey.PARENT } },
              // Keeps the NOT null-safe (a NULL schoolId yields false, not NULL).
              { schoolId: { not: null } },
              { schoolId: { in: [...scope.memberSchoolIds] } },
            ],
          },
        },
      ],
    };
    const senior: Prisma.RoleAssignmentWhereInput = {
      role: { key: { in: [RoleKey.SUPER_ADMIN, RoleKey.PRINCIPAL] } },
    };
    const withRoles: Prisma.UserWhereInput = {
      roleAssignments: { some: { AND: [active, inScope] } },
      AND: [
        { NOT: { roleAssignments: { some: { AND: [active, senior] } } } },
        // Security (audit H1): a user who also holds a role outside the caller's
        // schools/branches is not theirs to see, edit, disable or reset.
        { NOT: { roleAssignments: { some: { AND: [active, outOfScope] } } } },
      ],
    };
    // Live QA (I-9): a user whose roles were all ended (often also disabled)
    // vanished from the school's list and could not be re-enabled there. Such
    // a user stays visible only if every role they ever held was in scope and
    // none was Super Admin / Principal, so no other school's or senior account
    // becomes reachable.
    const withoutRoles: Prisma.UserWhereInput = {
      roleAssignments: { some: inScope, none: active },
      AND: [
        { NOT: { roleAssignments: { some: senior } } },
        { NOT: { roleAssignments: { some: outOfScope } } },
      ],
    };
    return { OR: [withRoles, withoutRoles] };
  }

  async list(scope: Scope, query: UserQueryDto) {
    const search = containsInsensitive(query.search);
    const active = activeAssignmentWhere();
    const where: Prisma.UserWhereInput = {
      AND: [
        this.visibleWhere(scope),
        { status: query.status },
        search
          ? { OR: [{ name: search }, { email: search }, { phone: search }] }
          : {},
        query.role
          ? {
              roleAssignments: {
                some: { AND: [active, { role: { key: query.role } }] },
              },
            }
          : {},
        query.branchId
          ? {
              roleAssignments: {
                some: { AND: [active, { branchId: query.branchId }] },
              },
            }
          : {},
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: userInclude(),
        orderBy: { name: 'asc' },
        ...toSkipTake(query),
      }),
      this.prisma.user.count({ where }),
    ]);
    return { rows, total };
  }

  findVisible(scope: Scope, id: string) {
    return this.prisma.user.findFirst({
      where: { AND: [{ id }, this.visibleWhere(scope)] },
      include: userInclude(),
    });
  }

  /** Which of email / phone another account already uses (unique columns). */
  async contactsInUse(
    contact: { email?: string; phone?: string },
    exceptUserId?: string,
  ): Promise<{ email: boolean; phone: boolean }> {
    const or: Prisma.UserWhereInput[] = [];
    if (contact.email) or.push({ email: contact.email });
    if (contact.phone) or.push({ phone: contact.phone });
    if (or.length === 0) return { email: false, phone: false };
    const rows = await this.prisma.user.findMany({
      where: { OR: or, ...(exceptUserId && { NOT: { id: exceptUserId } }) },
      select: { email: true, phone: true },
    });
    return {
      email: !!contact.email && rows.some((r) => r.email === contact.email),
      phone: !!contact.phone && rows.some((r) => r.phone === contact.phone),
    };
  }

  findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      include: userInclude(),
    });
  }

  create(
    data: Prisma.UserUncheckedCreateInput,
    assignments: Prisma.RoleAssignmentUncheckedCreateWithoutUserInput[],
    db: Prisma.TransactionClient = this.prisma,
  ) {
    return db.user.create({
      data: { ...data, roleAssignments: { create: assignments } },
      include: userInclude(),
    });
  }

  update(id: string, data: Prisma.UserUncheckedUpdateInput) {
    return this.prisma.user.update({
      where: { id },
      data,
      include: userInclude(),
    });
  }

  addAssignment(data: Prisma.RoleAssignmentUncheckedCreateInput) {
    return this.prisma.roleAssignment.create({ data });
  }

  findAssignment(userId: string, id: string) {
    return this.prisma.roleAssignment.findFirst({
      where: { id, userId, ...activeAssignmentWhere() },
      include: { role: { select: { key: true, schoolId: true } } },
    });
  }

  endAssignment(id: string) {
    return this.prisma.roleAssignment.update({
      where: { id },
      data: { validUntil: new Date() },
    });
  }
}
