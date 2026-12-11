import type { AppConfigService } from '../../config/app-config.service';
import { logOnlyChannels } from './log-only-channels';

const configOf = (env: Record<string, string | undefined>) =>
  ({ get: (key: string) => env[key] }) as unknown as Pick<
    AppConfigService,
    'get'
  >;

describe('logOnlyChannels', () => {
  it('lists every channel when no provider is configured', () => {
    expect(
      logOnlyChannels(
        configOf({
          EMAIL_DRIVER: 'log',
          SMS_DRIVER: 'log',
          WHATSAPP_DRIVER: 'log',
        }),
      ),
    ).toEqual(['EMAIL', 'SMS', 'WHATSAPP', 'PUSH']);
  });

  it('leaves out channels with a real provider', () => {
    expect(
      logOnlyChannels(
        configOf({
          EMAIL_DRIVER: 'smtp',
          SMS_DRIVER: 'android-relay',
          WHATSAPP_DRIVER: 'log',
          FCM_SERVICE_ACCOUNT_JSON: '{}',
        }),
      ),
    ).toEqual(['WHATSAPP']);
  });
});
