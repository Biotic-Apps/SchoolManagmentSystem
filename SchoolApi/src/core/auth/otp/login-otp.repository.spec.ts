import type { PrismaService } from '../../prisma/prisma.service';
import { LoginOtpRepository } from './login-otp.repository';
import { OTP_DAILY_WINDOW_MS, OTP_LOCK_WINDOW_MS } from './otp-code';

const NOW = new Date('2026-12-09T10:00:00Z');

/** Sums `attempts` as Postgres would: 30-minute window vs. the 24 h window. */
function repositoryWith(recent: number, daily: number) {
  const aggregate = jest.fn(
    ({ where }: { where: { createdAt: { gte: Date } } }) => {
      const span = NOW.getTime() - where.createdAt.gte.getTime();
      const attempts = span <= OTP_LOCK_WINDOW_MS ? recent : daily;
      return Promise.resolve({ _sum: { attempts } });
    },
  );
  const prisma = { loginOtp: { aggregate } } as unknown as PrismaService;
  return new LoginOtpRepository(prisma);
}

describe('LoginOtpRepository.isBlocked (audit S12)', () => {
  it('blocks after 10 wrong codes in 30 minutes', async () => {
    await expect(repositoryWith(10, 10).isBlocked('a@x.pk', NOW)).resolves.toBe(
      true,
    );
  });

  it('blocks after 30 wrong codes in 24 hours, even when slow', async () => {
    await expect(repositoryWith(2, 30).isBlocked('a@x.pk', NOW)).resolves.toBe(
      true,
    );
  });

  it('allows codes below both caps', async () => {
    await expect(repositoryWith(9, 29).isBlocked('a@x.pk', NOW)).resolves.toBe(
      false,
    );
  });

  it('counts codes issued in the last 24 hours', async () => {
    const count = jest.fn().mockResolvedValue(4);
    const repo = new LoginOtpRepository({
      loginOtp: { count },
    } as unknown as PrismaService);
    await expect(repo.issuedToday('a@x.pk', NOW)).resolves.toBe(4);
    expect(count).toHaveBeenCalledWith({
      where: {
        email: 'a@x.pk',
        createdAt: { gte: new Date(NOW.getTime() - OTP_DAILY_WINDOW_MS) },
      },
    });
  });
});
