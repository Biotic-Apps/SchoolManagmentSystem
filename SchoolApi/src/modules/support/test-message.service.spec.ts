import type { AppConfigService } from '../../config/app-config.service';
import type { AuditService } from '../../core/audit/audit.service';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { ChannelRegistry } from '../../core/notifications/channels/channel-registry';
import { TestMessageService } from './test-message.service';

function service(env: Record<string, unknown>, send = jest.fn()) {
  const channels = { get: () => ({ send }) } as unknown as ChannelRegistry;
  const config = {
    get: (key: string) => env[key],
  } as unknown as AppConfigService;
  const audit = { stage: jest.fn() } as unknown as AuditService;
  return new TestMessageService(channels, config, audit);
}

const user = { id: 'u1' } as AuthUser;

describe('TestMessageService', () => {
  it('says nothing was delivered when the channel only logs', async () => {
    const svc = service({ EMAIL_DRIVER: 'log' });
    await expect(
      svc.send(user, { channel: 'EMAIL', to: 'a@b.co' }),
    ).resolves.toEqual({ ok: true, logOnly: true });
  });

  it('reports a plain success for a real provider', async () => {
    const svc = service({ EMAIL_DRIVER: 'smtp' });
    await expect(
      svc.send(user, { channel: 'EMAIL', to: 'a@b.co' }),
    ).resolves.toEqual({ ok: true });
  });

  it('returns the provider error', async () => {
    const send = jest.fn().mockRejectedValue(new Error('SMTP down'));
    const svc = service({ EMAIL_DRIVER: 'smtp' }, send);
    await expect(
      svc.send(user, { channel: 'EMAIL', to: 'a@b.co' }),
    ).resolves.toEqual({ ok: false, error: 'SMTP down' });
  });
});
