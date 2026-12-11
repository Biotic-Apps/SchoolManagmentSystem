import type { Prisma } from '../../generated/prisma/client';
import { OPEN_STATUSES } from './dto/application-input.dto';
import { phoneKey } from './public-status-lookup';

interface ChildKey {
  firstName: string;
  lastName: string;
  dob: string;
}

interface GuardianKey {
  phone?: string | null;
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

const nameKey = (child: { firstName?: unknown; lastName?: unknown }) =>
  `${text(child.firstName)} ${text(child.lastName)}`
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

function phonesOf(guardians: unknown): Set<string> {
  if (!Array.isArray(guardians)) return new Set();
  return new Set(
    guardians
      .map((g: unknown) =>
        g && typeof g === 'object'
          ? phoneKey((g as Record<string, unknown>).phone)
          : null,
      )
      .filter((key): key is string => key !== null),
  );
}

/**
 * Same child: same name (case and spacing ignored) and date of birth, and a
 * guardian phone in common (in any format). Twins differ by name; another
 * family's child of the same name and birthday differs by phone.
 */
export function isSameApplicant(
  child: ChildKey,
  guardians: readonly GuardianKey[],
  other: { child: unknown; guardians: unknown },
): boolean {
  if (!other.child || typeof other.child !== 'object') return false;
  const theirs = other.child as Record<string, unknown>;
  if (theirs.dob !== child.dob || nameKey(theirs) !== nameKey(child))
    return false;
  const phones = phonesOf(other.guardians);
  return [...phonesOf(guardians)].some((key) => phones.has(key));
}

/**
 * An open application of the school for the same child, if any (live QA: the
 * same child, birthday and phone were accepted twice without a warning).
 */
export async function findOpenDuplicate(
  db: Prisma.TransactionClient,
  schoolId: string,
  child: ChildKey,
  guardians: readonly GuardianKey[],
): Promise<{ id: string; applicationNo: string } | null> {
  const candidates = await db.admissionApplication.findMany({
    where: {
      schoolId,
      status: { in: OPEN_STATUSES },
      child: { path: ['dob'], equals: child.dob },
    },
    select: { id: true, applicationNo: true, child: true, guardians: true },
    orderBy: { createdAt: 'asc' },
    take: 50,
  });
  const match = candidates.find((row) =>
    isSameApplicant(child, guardians, row),
  );
  return match ? { id: match.id, applicationNo: match.applicationNo } : null;
}
