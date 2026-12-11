import { Injectable } from '@nestjs/common';
import type { EarlyLeave } from '../../../generated/prisma/client';
import { formatDate } from '../../../core/common/dates';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { SchoolPeopleService } from '../../school-day/school-people.service';
import type { EarlyLeaveDto } from '../dto/pickup.dto';
import { canDecideEarlyLeave } from './early-leave-rules';

export type EarlyLeaveRow = EarlyLeave & {
  student: { id: string; firstName: string; lastName: string };
};

export const EARLY_LEAVE_INCLUDE = {
  student: { select: { id: true, firstName: true, lastName: true } },
} as const;

/** Early-leave rows → DTOs with requester/decider/pickup-person names. */
@Injectable()
export class EarlyLeaveMapper {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: SchoolPeopleService,
  ) {}

  /** `scope`: the reader's, so each row says whether they may decide it. */
  async toDtos(rows: EarlyLeaveRow[], scope?: Scope): Promise<EarlyLeaveDto[]> {
    const userIds = rows.flatMap((r) =>
      r.decidedById ? [r.requestedById, r.decidedById] : [r.requestedById],
    );
    const personIds = rows
      .map((r) => r.pickupPersonId)
      .filter((id): id is string => !!id);
    const sectionIds = [...new Set(rows.map((r) => r.sectionId))];
    const [names, persons, sections] = await Promise.all([
      this.people.names(userIds),
      personIds.length > 0
        ? this.prisma.pickupPerson.findMany({
            where: { id: { in: personIds } },
            select: { id: true, name: true },
          })
        : [],
      sectionIds.length > 0
        ? this.prisma.section.findMany({
            where: { id: { in: sectionIds } },
            select: {
              id: true,
              name: true,
              schoolClass: { select: { name: true } },
            },
          })
        : [],
    ]);
    const sectionsById = new Map(sections.map((s) => [s.id, s]));
    const personNames = new Map(persons.map((p) => [p.id, p.name]));
    const ref = (id: string) => ({ id, name: names.get(id) ?? '' });
    return rows.map((row) => ({
      id: row.id,
      student: {
        id: row.student.id,
        name: `${row.student.firstName} ${row.student.lastName}`,
        className: sectionsById.get(row.sectionId)?.schoolClass.name ?? null,
        sectionName: sectionsById.get(row.sectionId)?.name ?? null,
      },
      sectionId: row.sectionId,
      date: formatDate(row.date),
      time: row.time,
      reason: row.reason,
      pickupPerson: row.pickupPersonId
        ? {
            id: row.pickupPersonId,
            name: personNames.get(row.pickupPersonId) ?? '',
          }
        : null,
      status: row.status,
      requestedBy: ref(row.requestedById),
      decidedBy: row.decidedById ? ref(row.decidedById) : null,
      comment: row.comment,
      canDecide:
        !!scope &&
        row.status === 'REQUESTED' &&
        canDecideEarlyLeave(scope, row),
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async toDto(row: EarlyLeaveRow, scope?: Scope): Promise<EarlyLeaveDto> {
    const [dto] = await this.toDtos([row], scope);
    return dto;
  }
}
