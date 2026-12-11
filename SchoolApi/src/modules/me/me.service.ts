import { Injectable } from '@nestjs/common';
import { AuditService } from '../../core/audit/audit.service';
import { LockoutService } from '../../core/auth/lockout.service';
import { PasswordHasher } from '../../core/auth/password/password-hasher';
import { SessionsService } from '../../core/auth/sessions/sessions.service';
import { UserAuthPolicyService } from '../../core/auth/policy/user-auth-policy.service';
import { TwoFactorService } from '../../core/auth/two-factor/two-factor.service';
import { normalizePhone } from '../../core/auth/identifier';
import { forbidden, invalid } from '../../core/common/errors/errors';
import type { AuthUser } from '../../core/common/types/auth-user';
import { UrlSigner } from '../../core/files/url-signer';
import { AccessCache } from '../../core/rbac/access/access-cache';
import { RoleKey } from '../../core/rbac/role-key.enum';
import { toAssignmentDto } from '../users/assignment.mapper';
import type { MeChildDto, MeDto, MeUserDto } from './dto/me.dto';
import type { UpdateMeDto } from './dto/update-me.dto';
import { MeRepository } from './me.repository';

@Injectable()
export class MeService {
  constructor(
    private readonly repository: MeRepository,
    private readonly access: AccessCache,
    private readonly signer: UrlSigner,
    private readonly audit: AuditService,
    private readonly twoFactor: TwoFactorService,
    private readonly policies: UserAuthPolicyService,
    private readonly hasher: PasswordHasher,
    private readonly lockout: LockoutService,
    private readonly sessions: SessionsService,
  ) {}

  async get(user: AuthUser): Promise<MeDto> {
    const [profile, assignments, twoFactor, policies] = await Promise.all([
      this.repository.findUser(user.id),
      this.access.assignments(user.id),
      this.twoFactor.status(user.id),
      this.policies.forUser(user.id),
    ]);
    return {
      user: {
        ...profile,
        twoFactorEnabled: twoFactor.enabled,
        twoFactorRequired: twoFactor.required,
      },
      twoFactor,
      sessionTimeoutMinutes: policies.sessionTimeoutMinutes,
      activeRole: user.activeRole,
      roles: user.roles,
      permissions: [...user.permissions].sort(),
      assignments: assignments.map(toAssignmentDto),
      children: user.roles.includes(RoleKey.PARENT)
        ? await this.children(user.id)
        : [],
    };
  }

  private async children(userId: string): Promise<MeChildDto[]> {
    const rows = await this.repository.children(userId);
    return rows.map((row) => {
      const e = row.enrollments[0];
      return {
        id: row.id,
        name: `${row.firstName} ${row.lastName}`.trim(),
        admissionNo: row.admissionNo,
        photoUrl: row.photoFileId
          ? this.signer.sign(row.photoFileId).url
          : null,
        className: e?.section.schoolClass.name ?? '',
        sectionName: e?.section.name ?? '',
        branchId: e?.branchId ?? null,
        branchName: e?.branch.name ?? '',
        sessionName: e?.session.name ?? '',
      };
    });
  }

  async update(user: AuthUser, dto: UpdateMeDto): Promise<MeUserDto> {
    const before = await this.repository.findUser(user.id);
    // Clients (web, Android) send the whole profile: compare in the stored
    // form, so an unchanged mixed-case email or formatted phone is no change.
    const email = dto.email?.toLowerCase();
    const phone = dto.phone ? normalizePhone(dto.phone) : undefined;
    const emailChanged =
      email !== undefined && email !== before.email?.toLowerCase();
    const phoneChanged =
      phone !== undefined &&
      phone !== (before.phone ? normalizePhone(before.phone) : before.phone);
    const contactChanged = emailChanged || phoneChanged;
    if (contactChanged) {
      await this.assertReauthenticated(user, before, dto);
      // Checked after the password, so the form cannot probe for accounts.
      await this.assertContactFree(user.id, {
        email: emailChanged ? email : undefined,
        phone: phoneChanged ? phone : undefined,
      });
    }

    const after = await this.repository.updateUser(user.id, {
      name: dto.name?.trim(),
      email: emailChanged ? email : undefined,
      phone: phoneChanged ? phone : undefined,
    });
    if (contactChanged) {
      // Other devices must sign in again with the account's new identifier.
      await this.sessions.revokeAllForUser(user.id, {
        exceptFamilyId: user.sessionId,
      });
    }
    this.audit.stage({
      action: 'user.update_self',
      entityType: 'User',
      entityId: user.id,
      before,
      after,
    });
    return after;
  }

  /** A login email / phone of another account is a field error, not "Record already exists". */
  private async assertContactFree(
    userId: string,
    contact: { email?: string; phone?: string },
  ): Promise<void> {
    const taken = await this.repository.contactsTaken(userId, contact);
    const details = [
      ...(taken.email
        ? [
            {
              field: 'email',
              message: 'This email is already used by another account',
            },
          ]
        : []),
      ...(taken.phone
        ? [
            {
              field: 'phone',
              message: 'This phone number is already used by another account',
            },
          ]
        : []),
    ];
    if (details.length)
      throw invalid(details.map((d) => d.message).join('; '), details);
  }

  /**
   * The login email/phone receive password resets, so changing them needs the
   * current password (audit S15), counted toward the account lockout like
   * `POST /auth/password/change`; a temporary password is not enough.
   */
  private async assertReauthenticated(
    user: AuthUser,
    before: { mustChangePassword: boolean },
    dto: UpdateMeDto,
  ): Promise<void> {
    if (before.mustChangePassword) {
      throw forbidden(
        'Change your temporary password before changing your email or phone',
      );
    }
    if (!dto.currentPassword) {
      throw invalid(
        'Enter your current password to change your email or phone',
        [
          {
            field: 'currentPassword',
            message: 'Current password is required',
          },
        ],
      );
    }
    const account = await this.repository.credentials(user.id);
    this.lockout.assertNotLocked(account);
    if (
      !(await this.hasher.verify(account.passwordHash, dto.currentPassword))
    ) {
      await this.lockout.registerFailure(
        user.id,
        'Current password is incorrect',
      );
    }
  }
}
