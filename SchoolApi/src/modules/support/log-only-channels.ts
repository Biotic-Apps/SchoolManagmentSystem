import type { AppConfigService } from '../../config/app-config.service';

export type DeliveryChannel = 'EMAIL' | 'SMS' | 'WHATSAPP' | 'PUSH';

/**
 * Channels without a real provider: their messages are only written to the
 * server log (or fail in production), so "no failed notifications" does not
 * mean anything reached anyone.
 */
export function logOnlyChannels(
  config: Pick<AppConfigService, 'get'>,
): DeliveryChannel[] {
  const channels: DeliveryChannel[] = [];
  if (config.get('EMAIL_DRIVER') === 'log') channels.push('EMAIL');
  if (config.get('SMS_DRIVER') === 'log') channels.push('SMS');
  if (config.get('WHATSAPP_DRIVER') === 'log') channels.push('WHATSAPP');
  if (!config.get('FCM_SERVICE_ACCOUNT_JSON')) channels.push('PUSH');
  return channels;
}
