import { Injectable } from '@nestjs/common';
import type { Guardian, Prisma } from '../../../generated/prisma/client';
import { normalizePhone } from '../../../core/auth/identifier';
import { cnicForms, normalizeCnic } from '../../../core/common/cnic';
import { conflict, invalid } from '../../../core/common/errors/errors';
import { phoneForms } from '../../../core/common/phone';
import { AppConfigService } from '../../../config/app-config.service';
import type {
  GuardianInputDto,
  PrimaryGuardianInputDto,
} from '../dto/guardian-input.dto';
import type { ParentLoginDto } from '../dto/parent-login.dto';
import { ParentLoginWriter } from './parent-login.writer';

export interface AttachGuardiansInput {
  schoolId: string;
  studentId: string;
  guardians: PrimaryGuardianInputDto[];
  actorId: string;
}

export interface AttachedGuardians {
  /** Logins whose access cache must be refreshed after commit. */
  userIds: string[];
  parentLogins: ParentLoginDto[];
}

export function assertOnePrimary(
  guardians: { isPrimary: boolean; phone: string; cnic?: string | null }[],
): void {
  if (guardians.filter((g) => g.isPrimary).length !== 1)
    throw invalid('Exactly one guardian must be primary');
  const phones = guardians.map((g) => normalizePhone(g.phone));
  if (new Set(phones).size !== phones.length)
    throw invalid('Guardians must have different phone numbers');
  const cnics = guardians.flatMap((g) => normalizeCnic(g.cnic) ?? []);
  if (new Set(cnics).size !== cnics.length)
    throw invalid('Guardians must have different CNICs');
}

export interface ResolvedGuardian {
  guardian: Guardian;
  created: boolean;
}

/**
 * Finds the school's guardian by phone (siblings) or CNIC, or creates one.
 * A CNIC identifies one person, so a school never gets two guardians with
 * the same CNIC (owner decision 2026-12-11).
 */
@Injectable()
export class GuardianWriter {
  constructor(
    private readonly logins: ParentLoginWriter,
    private readonly config: AppConfigService,
  ) {}

  async findOrCreate(
    tx: Prisma.TransactionClient,
    schoolId: string,
    input: GuardianInputDto,
    actorId: string,
    cnicField = 'cnic',
  ): Promise<Guardian> {
    const { guardian } = await this.resolve(
      tx,
      schoolId,
      input,
      actorId,
      cnicField,
    );
    return guardian;
  }

  /**
   * `cnicField` is the request path a CNIC conflict is reported on, so the
   * screen shows it on that field (e.g. `guardians.1.cnic`).
   */
  async resolve(
    tx: Prisma.TransactionClient,
    schoolId: string,
    input: GuardianInputDto,
    actorId: string,
    cnicField = 'cnic',
  ): Promise<ResolvedGuardian> {
    const phone = normalizePhone(input.phone);
    const cnic = normalizeCnic(input.cnic);
    const existing = await this.findExisting(
      tx,
      schoolId,
      { phone, cnic },
      cnicField,
    );
    if (existing) return { guardian: existing, created: false };
    const guardian = await tx.guardian.create({
      data: {
        schoolId,
        name: input.name.trim(),
        relation: input.relation,
        cnic,
        phone,
        email: input.email?.toLowerCase(),
        occupation: input.occupation,
        address: input.address,
        createdById: actorId,
      },
    });
    return { guardian, created: true };
  }

  /**
   * The active guardian with this phone (any stored format) or CNIC. Phone
   * and CNIC of two different guardians is refused rather than guessed.
   */
  private async findExisting(
    tx: Prisma.TransactionClient,
    schoolId: string,
    key: { phone: string; cnic: string | null },
    cnicField: string,
  ): Promise<Guardian | null> {
    const country = this.config.get('DEFAULT_PHONE_COUNTRY');
    const byPhone = await tx.guardian.findFirst({
      where: {
        schoolId,
        phone: { in: phoneForms(key.phone, country) },
        status: 'ACTIVE',
      },
      orderBy: { createdAt: 'asc' },
    });
    if (!key.cnic) return byPhone;
    const byCnic = await tx.guardian.findFirst({
      where: { schoolId, cnic: { in: cnicForms(key.cnic) }, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
    if (byCnic && byPhone && byCnic.id !== byPhone.id) {
      throw conflict(
        `This CNIC belongs to ${byCnic.name}, but phone ${key.phone} belongs to ${byPhone.name}. Check the CNIC and phone.`,
        { field: cnicField },
      );
    }
    if (byCnic) return byCnic;
    // Phone match without a CNIC on file: keep the CNIC so the next entry
    // with it (even under another phone) finds this guardian.
    if (byPhone && !byPhone.cnic) {
      return tx.guardian.update({
        where: { id: byPhone.id },
        data: { cnic: key.cnic },
      });
    }
    // Phone belongs to a guardian with a different CNIC on file: one of the
    // two is mistyped, so refuse rather than silently drop the typed CNIC.
    if (byPhone?.cnic && normalizeCnic(byPhone.cnic) !== key.cnic) {
      throw conflict(
        `Phone ${key.phone} belongs to ${byPhone.name}, whose CNIC on file is different. Check the CNIC and phone.`,
        { field: cnicField },
      );
    }
    return byPhone;
  }

  /** Staff-entered guardians are linked VERIFIED at once and get a parent login. */
  async attachVerified(
    tx: Prisma.TransactionClient,
    input: AttachGuardiansInput,
  ): Promise<AttachedGuardians> {
    assertOnePrimary(input.guardians);
    const userIds: string[] = [];
    const parentLogins: ParentLoginDto[] = [];
    for (const [index, entry] of input.guardians.entries()) {
      const guardian = await this.findOrCreate(
        tx,
        input.schoolId,
        entry,
        input.actorId,
        `guardians.${index}.cnic`,
      );
      await tx.studentGuardian.create({
        data: {
          schoolId: input.schoolId,
          studentId: input.studentId,
          guardianId: guardian.id,
          relation: entry.relation,
          isPrimary: entry.isPrimary,
          status: 'VERIFIED',
          verifiedById: input.actorId,
          verifiedAt: new Date(),
          createdById: input.actorId,
        },
      });
      const login = await this.logins.ensure(tx, guardian, input.actorId);
      parentLogins.push(login);
      const linked = await tx.guardian.findUnique({
        where: { id: guardian.id },
        select: { userId: true },
      });
      if (linked?.userId) userIds.push(linked.userId);
    }
    return { userIds, parentLogins };
  }
}
