import { cnicForms, normalizeCnic } from '../../../../core/common/cnic';
import { phoneVariants } from '../../validation/fields';
import type { Db } from '../kind-handler';

export interface GuardianRef {
  /** Guardian id; `row:<n>` for one the file itself will create. */
  id: string;
  userId: string | null;
  name: string;
  /** Digits only. */
  cnic: string | null;
}

interface GuardianRow {
  id: string;
  userId: string | null;
  name: string;
  phone: string;
  cnic: string | null;
}

/**
 * Mirrors GuardianWriter for a whole file: the school's guardian with the
 * CNIC, else the phone. Rows are recorded as they would commit, so a later
 * row is checked against guardians the file creates (or gives a CNIC).
 */
export class GuardianMatcher {
  private readonly byCnic = new Map<string, GuardianRef>();
  private readonly byPhone = new Map<string, GuardianRef>();

  constructor(rows: GuardianRow[]) {
    for (const row of rows) {
      const ref: GuardianRef = {
        id: row.id,
        userId: row.userId,
        name: row.name,
        cnic: normalizeCnic(row.cnic),
      };
      if (ref.cnic && !this.byCnic.has(ref.cnic))
        this.byCnic.set(ref.cnic, ref);
      if (!this.byPhone.has(row.phone)) this.byPhone.set(row.phone, ref);
    }
  }

  private phoneMatch(phone: string | null): GuardianRef | null {
    for (const variant of phone ? phoneVariants(phone) : []) {
      const found = this.byPhone.get(variant);
      if (found) return found;
    }
    return null;
  }

  private cnicMatch(cnic: string | null): GuardianRef | null {
    const digits = normalizeCnic(cnic);
    return digits ? (this.byCnic.get(digits) ?? null) : null;
  }

  find(cnic: string | null, phone: string | null): GuardianRef | null {
    return this.cnicMatch(cnic) ?? this.phoneMatch(phone);
  }

  /** Why the row cannot commit: its CNIC and phone are two different guardians. */
  conflict(cnic: string | null, phone: string | null): string | null {
    const byCnic = this.cnicMatch(cnic);
    const byPhone = this.phoneMatch(phone);
    if (byCnic && byPhone && byCnic.id !== byPhone.id)
      return `This CNIC belongs to ${byCnic.name}, but the phone belongs to ${byPhone.name}`;
    // Same rule as GuardianWriter: the phone's guardian has another CNIC on file.
    const digits = normalizeCnic(cnic);
    if (!byCnic && byPhone?.cnic && digits && byPhone.cnic !== digits)
      return `The phone belongs to ${byPhone.name}, whose CNIC on file is different`;
    return null;
  }

  /** Applies what committing the row does: create, or fill in a missing CNIC. */
  record(
    rowId: string,
    name: string,
    cnic: string | null,
    phone: string | null,
  ): void {
    const digits = normalizeCnic(cnic);
    const found = this.find(digits, phone);
    if (found) {
      if (digits && !found.cnic) {
        found.cnic = digits;
        this.byCnic.set(digits, found);
      }
      return;
    }
    const ref: GuardianRef = { id: rowId, userId: null, name, cnic: digits };
    if (digits) this.byCnic.set(digits, ref);
    if (phone) this.byPhone.set(phone, ref);
  }
}

/** Active guardians of the school with any of these phones or CNICs. */
export async function loadGuardianMatcher(
  db: Db,
  schoolId: string,
  keys: { phone?: string | null; cnic?: string | null }[],
): Promise<GuardianMatcher> {
  const phones = keys.flatMap((k) => (k.phone ? phoneVariants(k.phone) : []));
  const cnics = keys.flatMap((k) => cnicForms(k.cnic));
  if (!phones.length && !cnics.length) return new GuardianMatcher([]);
  const rows = await db.guardian.findMany({
    where: {
      schoolId,
      status: 'ACTIVE',
      OR: [{ phone: { in: phones } }, { cnic: { in: cnics } }],
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true, userId: true, name: true, phone: true, cnic: true },
  });
  return new GuardianMatcher(rows);
}
