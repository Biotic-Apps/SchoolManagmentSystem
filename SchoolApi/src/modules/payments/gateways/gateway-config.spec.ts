import { Logger } from '@nestjs/common';
import type { Invoice } from '../../../generated/prisma/client';
import type { AppConfigService } from '../../../config/app-config.service';
import { ErrorCode } from '../../../core/common/errors/error-code.enum';
import { EasypaisaGateway } from './easypaisa.gateway';
import { JazzCashGateway } from './jazzcash.gateway';
import { GATEWAY_UNAVAILABLE } from './payment-gateway';

const KEYS = [
  'JAZZCASH_MERCHANT_ID',
  'JAZZCASH_PASSWORD',
  'JAZZCASH_INTEGRITY_SALT',
  'EASYPAISA_STORE_ID',
  'EASYPAISA_HASH_KEY',
];

describe('online gateways without credentials', () => {
  const saved: Record<string, string | undefined> = {};
  let logError: jest.SpyInstance;
  const config = {
    get: () => 'https://school.test',
  } as unknown as AppConfigService;
  const invoice = { id: '00000000-0000-0000-0000-000000000001' } as Invoice;

  beforeEach(() => {
    for (const key of KEYS) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    jest.restoreAllMocks();
  });

  it.each([
    ['JazzCash', new JazzCashGateway(config)],
    ['Easypaisa', new EasypaisaGateway(config)],
  ])(
    '%s refuses with a friendly GATEWAY_DISABLED and logs the missing key',
    async (_name, gateway) => {
      const error = (await gateway
        .initiate(invoice, 1000n)
        .catch((e: unknown) => e)) as { code: string; message: string };
      expect(error.code).toBe(ErrorCode.GATEWAY_DISABLED);
      expect(error.message).toBe(GATEWAY_UNAVAILABLE);
      expect(error.message).not.toMatch(/_ID|_KEY|configured/);
      expect(logError).toHaveBeenCalledWith(
        expect.stringMatching(/(JAZZCASH_MERCHANT_ID|EASYPAISA_STORE_ID)/),
      );
    },
  );

  it('reports itself unconfigured until every credential is set', () => {
    const jazzcash = new JazzCashGateway(config);
    const easypaisa = new EasypaisaGateway(config);
    expect(jazzcash.isConfigured()).toBe(false);
    expect(easypaisa.isConfigured()).toBe(false);
    process.env.JAZZCASH_MERCHANT_ID = 'm';
    process.env.JAZZCASH_PASSWORD = 'p';
    expect(jazzcash.isConfigured()).toBe(false);
    process.env.JAZZCASH_INTEGRITY_SALT = 's';
    expect(jazzcash.isConfigured()).toBe(true);
    process.env.EASYPAISA_STORE_ID = 'st';
    process.env.EASYPAISA_HASH_KEY = 'h';
    expect(easypaisa.isConfigured()).toBe(true);
  });
});
