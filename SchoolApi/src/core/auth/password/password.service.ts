import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { publicWebUrl } from '../../../config/public-web-url';
import { AppConfigService } from '../../../config/app-config.service';
import { AuditService } from '../../audit/audit.service';
import { invalid } from '../../common/errors/errors';
import { AppError } from '../../common/errors/app-error';
import { ErrorCode } from '../../common/errors/error-code.enum';
import { NotificationService } from '../../notifications/notification.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthStateCache } from '../auth-state.cache';
import { parseIdentifier } from '../identifier';
import { SessionsService } from '../sessions/sessions.service';
import { TokenService } from '../token.service';
import { LockoutService } from '../lockout.service';
import { UserAccountRepository } from '../user-account.repository';
import { PasswordHasher } from './password-hasher';
import { PasswordPolicyService } from './password-policy.service';
import { RESET_WINDOW_MS, resetCooldownActive } from './reset-cooldown';
import {
  RESET_CODE_MAX_ATTEMPTS,
  hashResetCode,
  newResetCode,
  resetCodeMatches,
} from './reset-code';

/** Codes and links live 15 minutes (common practice for emailed reset codes). */
const RESET_TTL_MINUTES = 15;
const INVALID_CODE = 'This code is wrong or has expired. Ask for a new code.';

@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UserAccountRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly sessions: SessionsService,
    private readonly state: AuthStateCache,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
    private readonly policy: PasswordPolicyService,
    private readonly lockout: LockoutService,
  ) {}

  /** Always succeeds from the caller's view (no user enumeration). */
  async forgot(identifier: string): Promise<void> {
    const user = await this.users.findByIdentifier(parseIdentifier(identifier));
    if (!user || user.status !== 'ACTIVE') return;
    // Per-account cooldown (audit S13): no reset SMS/email flooding.
    const recent = await this.prisma.passwordResetToken.findMany({
      where: {
        userId: user.id,
        createdAt: { gte: new Date(Date.now() - RESET_WINDOW_MS) },
      },
      select: { createdAt: true },
    });
    if (resetCooldownActive(recent.map((r) => r.createdAt))) return;

    // Only the newest message works: an older code or link stops working.
    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    const id = randomUUID();
    const token = this.tokens.newOpaqueToken();
    const code = newResetCode();
    await this.prisma.passwordResetToken.create({
      data: {
        id,
        userId: user.id,
        tokenHash: this.tokens.hash(token),
        codeHash: hashResetCode(id, code),
        expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000),
      },
    });
    if (!this.config.isProduction) {
      this.logger.log(
        `[dev] password reset for ${user.id}: code ${code}, token ${token}`,
      );
    }
    const web = publicWebUrl(this.config);
    const link = web ? `${web}/reset-password?token=${token}` : null;
    const email = !!user.email;
    await this.notifications.sendDirect({
      userId: user.id,
      channel: email ? 'EMAIL' : 'SMS',
      title: `${code} is your eSchool password reset code`,
      body: email
        ? `Your eSchool password reset code is: ${code}\n\n` +
          `Enter it on the "Reset password" screen together with your email or phone. ` +
          `It expires in ${RESET_TTL_MINUTES} minutes and works once.` +
          (link
            ? `\n\nOr open this link to choose a new password: ${link}`
            : '') +
          "\n\nIf you didn't ask for this, ignore this email; your password stays the same. " +
          'Never share this code with anyone, including school staff.'
        : `eSchool password reset code: ${code}. Valid ${RESET_TTL_MINUTES} min. Don't share it with anyone.`,
      extras:
        link && email
          ? { action: { label: 'Choose a new password', url: link } }
          : undefined,
    });
  }

  /** Reset with the 6-digit code typed together with the email or phone. */
  async resetWithCode(
    identifier: string,
    code: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.users.findByIdentifier(parseIdentifier(identifier));
    const record = user
      ? await this.prisma.passwordResetToken.findFirst({
          where: {
            userId: user.id,
            usedAt: null,
            codeHash: { not: null },
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: 'desc' },
        })
      : null;
    if (!record?.codeHash || record.attempts >= RESET_CODE_MAX_ATTEMPTS) {
      throw invalid(INVALID_CODE);
    }
    if (!resetCodeMatches(record.codeHash, record.id, code)) {
      await this.prisma.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { attempts: { increment: 1 } },
      });
      throw invalid(INVALID_CODE);
    }
    await this.completeReset(record.id, record.userId, newPassword);
  }

  async reset(token: string, newPassword: string): Promise<void> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: this.tokens.hash(token) },
    });
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw invalid('Invalid or expired reset token');
    }
    await this.completeReset(record.id, record.userId, newPassword);
  }

  private async completeReset(
    recordId: string,
    userId: string,
    newPassword: string,
  ): Promise<void> {
    // Checked before the row is claimed so a rejected password can be retried.
    await this.policy.assertForUser(userId, newPassword);
    const claimed = await this.prisma.passwordResetToken.updateMany({
      where: { id: recordId, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0) throw invalid('Invalid or expired reset token');

    const hash = await this.hasher.hash(newPassword);
    await this.users.setPassword(userId, hash, {
      mustChangePassword: false,
      bumpTokenVersion: true,
    });
    await this.sessions.revokeAllForUser(userId);
    this.audit.stage({
      action: 'auth.password_reset',
      entityType: 'User',
      entityId: userId,
      actorId: userId,
    });
  }

  async change(
    userId: string,
    currentFamilyId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new AppError(
        ErrorCode.INVALID_CREDENTIALS,
        'Current password is incorrect',
      );
    }
    // A stolen access token must not allow guessing the password: wrong
    // current passwords count toward the account lockout (security.md §1).
    this.lockout.assertNotLocked(user);
    if (!(await this.hasher.verify(user.passwordHash, currentPassword))) {
      await this.lockout.registerFailure(
        userId,
        'Current password is incorrect',
      );
    }
    await this.policy.assertForUser(userId, newPassword);
    if (currentPassword === newPassword) {
      throw invalid('New password must differ from the current one');
    }
    const hash = await this.hasher.hash(newPassword);
    await this.users.setPassword(userId, hash, {
      mustChangePassword: false,
      bumpTokenVersion: false,
    });
    await this.sessions.revokeAllForUser(userId, {
      exceptFamilyId: currentFamilyId,
    });
    await this.state.invalidateUser(userId);
    this.audit.stage({
      action: 'auth.password_change',
      entityType: 'User',
      entityId: userId,
    });
  }
}
