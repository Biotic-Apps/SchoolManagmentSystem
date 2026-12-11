import type { Prisma } from '../../../generated/prisma/client';
import { formatDate } from '../../../core/common/dates';
import type {
  MeetingBriefDto,
  NoticeBriefDto,
} from '../dto/daily-dashboard.dto';

interface NoticeRow {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  publishedAt: Date | null;
  /** The user's own recipient row; none for a late joiner who has not opened it. */
  recipients: { readAt: Date | null }[];
}

interface MeetingRow {
  id: string;
  date: Date;
  startTime: string;
  endTime: string;
  mode: string;
  location: string | null;
  agenda: string;
  status: string;
  staffUser: { id: string; name: string };
}

export const toNoticeBrief = (r: NoticeRow): NoticeBriefDto => ({
  id: r.id,
  title: r.title,
  body: r.body,
  pinned: r.pinned,
  publishedAt: r.publishedAt?.toISOString() ?? null,
  read: (r.recipients[0]?.readAt ?? null) !== null,
});

export const toMeetingBrief = (m: MeetingRow): MeetingBriefDto => ({
  id: m.id,
  date: formatDate(m.date),
  startTime: m.startTime,
  endTime: m.endTime,
  mode: m.mode,
  location: m.location,
  agenda: m.agenda,
  status: m.status,
  staff: { userId: m.staffUser.id, name: m.staffUser.name },
});

/**
 * Published notices addressed to the user (recipient rows frozen at
 * publishing, plus `joined`: active notices whose audience they joined later,
 * see `liveNoticeWhere`), pinned first. `only` narrows them further (a
 * parent's selected child: see `childNoticeWhere`).
 */
export const noticeQuery = (
  userId: string,
  day: Date,
  take = 5,
  only?: Prisma.NoticeWhereInput,
  joined?: Prisma.NoticeWhereInput | null,
) =>
  ({
    where: {
      status: 'PUBLISHED',
      OR: [{ expiresOn: null }, { expiresOn: { gte: day } }],
      AND: [
        {
          OR: [
            { recipients: { some: { userId } } },
            ...(joined ? [joined] : []),
          ],
        },
        ...(only ? [only] : []),
      ],
    },
    select: {
      id: true,
      title: true,
      body: true,
      pinned: true,
      publishedAt: true,
      recipients: { where: { userId }, select: { readAt: true } },
    },
    orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }],
    take,
  }) satisfies Prisma.NoticeFindManyArgs;
