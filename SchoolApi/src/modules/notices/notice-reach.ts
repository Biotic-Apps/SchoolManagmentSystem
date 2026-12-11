import type { Prisma } from '../../generated/prisma/client';
import type { Scope } from '../../core/rbac/scope/scope';

/**
 * Notices a user may list: published ones addressed to them (frozen at
 * publishing, plus active ones whose audience they joined later), their own, and
 * (management) every notice of the schools/branches they manage, whatever the
 * audience, author or status. Global scope (super admin) sees all; it returns
 * no filter because Prisma treats `{}` inside OR as "match nothing".
 * `manages` is false for read-only staff (accountant, helper): branch scope
 * alone does not open drafts or notices addressed to others (C12).
 */
export function noticeReach(
  userId: string,
  scope: Scope,
  manages = true,
  joined?: Prisma.NoticeWhereInput | null,
): Prisma.NoticeWhereInput {
  if (scope.global) return {};
  const reach: Prisma.NoticeWhereInput[] = [
    { status: 'PUBLISHED', recipients: { some: { userId } } },
    { authorId: userId },
  ];
  // Active notices whose audience the user joined after publishing.
  if (joined) reach.push(joined);
  if (
    manages &&
    !scope.guardian &&
    (scope.schoolIds.size || scope.branchIds.size)
  )
    reach.push(scope.managedBranchFilter());
  return { OR: reach };
}

export interface NoticeListFilter {
  /** Branch view: the branch's notices plus school-level ones of its school. */
  branchId?: string;
  /** School of `branchId`. */
  schoolId?: string;
  status?: Prisma.NoticeWhereInput['status'];
  /** The user may write notices (see `noticeReach`). Default true. */
  manages?: boolean;
  /** `liveNoticeWhere` of the user: active notices of audiences joined later. */
  joined?: Prisma.NoticeWhereInput | null;
}

/** List filter: reach AND the branch view AND the status. */
export function noticeListWhere(
  userId: string,
  scope: Scope,
  filter: NoticeListFilter,
): Prisma.NoticeWhereInput {
  const and: Prisma.NoticeWhereInput[] = [];
  const reach = noticeReach(
    userId,
    scope,
    filter.manages ?? true,
    filter.joined,
  );
  if (reach.OR) and.push(reach);
  if (filter.branchId) {
    const branch: Prisma.NoticeWhereInput[] = [{ branchId: filter.branchId }];
    if (filter.schoolId)
      branch.push({ branchId: null, schoolId: filter.schoolId });
    and.push({ OR: branch });
  }
  return { ...(and.length ? { AND: and } : {}), status: filter.status };
}
