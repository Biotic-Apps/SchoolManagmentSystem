import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';

const USER_FIELDS = {
  id: true,
  name: true,
  email: true,
  phone: true,
  mustChangePassword: true,
} as const;

@Injectable()
export class MeRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUser(id: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: USER_FIELDS,
    });
  }

  /** Password check for login-contact changes (audit S15). */
  credentials(id: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: { passwordHash: true, lockedUntil: true },
    });
  }

  /**
   * Current children through VERIFIED guardian links, with the current
   * enrollment. Live QA: a withdrawn child stayed in the switcher and the
   * parent home page showed "Not found".
   */
  children(userId: string) {
    return this.prisma.student.findMany({
      where: {
        status: 'ACTIVE',
        guardianLinks: {
          some: { status: 'VERIFIED', guardian: { userId, status: 'ACTIVE' } },
        },
      },
      include: {
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            branch: { select: { name: true } },
            session: { select: { name: true } },
            section: {
              select: { name: true, schoolClass: { select: { name: true } } },
            },
          },
          take: 1,
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
  }

  /** Which of the new login email / phone another account already uses. */
  async contactsTaken(
    id: string,
    contact: { email?: string; phone?: string },
  ): Promise<{ email: boolean; phone: boolean }> {
    const or = [
      ...(contact.email ? [{ email: contact.email }] : []),
      ...(contact.phone ? [{ phone: contact.phone }] : []),
    ];
    if (or.length === 0) return { email: false, phone: false };
    const rows = await this.prisma.user.findMany({
      where: { OR: or, NOT: { id } },
      select: { email: true, phone: true },
    });
    return {
      email: !!contact.email && rows.some((r) => r.email === contact.email),
      phone: !!contact.phone && rows.some((r) => r.phone === contact.phone),
    };
  }

  updateUser(
    id: string,
    data: { name?: string; email?: string; phone?: string },
  ) {
    return this.prisma.user.update({
      where: { id },
      data: { ...data, updatedById: id },
      select: USER_FIELDS,
    });
  }
}
