import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AccessCache } from '../../rbac/access/access-cache';
import { SchoolSettingsReader } from '../../school-settings/school-settings.reader';

export interface SenderIdentity {
  /** Email display name (`notifications.email.fromName`). */
  fromName: string | null;
  /** SMS sender id (`notifications.sms.senderId`). */
  senderId: string | null;
  /**
   * School the message really belongs to (explicit, or the recipient's own school).
   * Used by the android-relay driver to pick the outbox; never a fallback school,
   * so codes for GLOBAL users are not queued on some school's relay phone.
   */
  schoolId: string | null;
}

/**
 * School branding of outgoing email/SMS: the explicit school, else the first school
 * of the recipient's assignments, else (GLOBAL users / no recipient) the oldest active
 * school for the sender NAME only. Settings come from the cached reader.
 */
@Injectable()
export class SenderIdentityResolver {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessCache,
    private readonly settings: SchoolSettingsReader,
  ) {}

  async forUser(
    userId?: string,
    explicitSchoolId?: string | null,
  ): Promise<SenderIdentity> {
    const ownSchoolId = explicitSchoolId ?? (await this.placedSchoolOf(userId));
    const brandSchoolId = ownSchoolId ?? (await this.oldestActiveSchool());
    if (!brandSchoolId)
      return { fromName: null, senderId: null, schoolId: null };
    const { email, sms } = await this.settings.notifications(brandSchoolId);
    return {
      fromName: email.fromName,
      senderId: sms.senderId,
      schoolId: ownSchoolId,
    };
  }

  private async placedSchoolOf(userId?: string): Promise<string | null> {
    if (!userId) return null;
    const assignments = await this.access.assignments(userId);
    return assignments.find((a) => a.schoolId)?.schoolId ?? null;
  }

  private async oldestActiveSchool(): Promise<string | null> {
    const school = await this.prisma.school.findFirst({
      where: { status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    return school?.id ?? null;
  }
}
