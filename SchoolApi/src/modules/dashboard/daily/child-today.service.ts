import { Injectable } from '@nestjs/common';
import { formatDate } from '../../../core/common/dates';
import { notFound } from '../../../core/common/errors/errors';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { today } from '../../../core/common/week';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { DiaryService } from '../../diary/diary.service';
import { childNoticeFilter } from '../../notices/notice-child-filter';
import { liveNoticeWhere } from '../../notices/notice-live-audience';
import { StudentPlacementService } from '../../school-day/student-placement.service';
import type { ChildTodayDto } from '../dto/daily-dashboard.dto';
import { noticeQuery, toMeetingBrief, toNoticeBrief } from './briefs';

/** Parent home for one verified child. */
@Injectable()
export class ChildTodayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly placement: StudentPlacementService,
    private readonly diary: DiaryService,
  ) {}

  async today(
    user: AuthUser,
    scope: Scope,
    studentId: string,
  ): Promise<ChildTodayDto> {
    if (!scope.guardian) throw notFound('Student');
    const child = await this.placement.read(scope, studentId);
    const day = today();
    const [entry, diary, notices, consentsPending, meeting] = await Promise.all(
      [
        this.prisma.attendanceEntry.findFirst({
          where: {
            studentId,
            register: { date: day, status: { in: ['SUBMITTED', 'LOCKED'] } },
          },
          select: { status: true },
        }),
        this.diary.list(user, scope, {
          sectionId: child.sectionId,
          date: formatDate(day),
        }),
        this.childNotices(user.id, studentId, day),
        this.prisma.activityConsent.count({
          where: {
            studentId,
            status: 'PENDING',
            activity: { status: 'ANNOUNCED' },
          },
        }),
        this.prisma.meeting.findFirst({
          where: { studentId, status: 'SCHEDULED', date: { gte: day } },
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
          include: { staffUser: { select: { id: true, name: true } } },
        }),
      ],
    );
    return {
      attendance: { status: entry?.status ?? 'UNMARKED' },
      diary,
      notices: notices.map(toNoticeBrief),
      consentsPending,
      nextMeeting: meeting ? toMeetingBrief(meeting) : null,
    };
  }

  /** Notices of the selected child only (not those of the parent's other children). */
  private async childNotices(userId: string, studentId: string, day: Date) {
    const [only, joined] = await Promise.all([
      childNoticeFilter(this.prisma, userId, studentId),
      liveNoticeWhere(this.prisma, userId, day),
    ]);
    return this.prisma.notice.findMany(
      noticeQuery(userId, day, 5, only ?? undefined, joined),
    );
  }
}
