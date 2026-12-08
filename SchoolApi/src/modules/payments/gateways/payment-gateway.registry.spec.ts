import type { Invoice, Payment } from '../../../generated/prisma/client';
import { AppError } from '../../../core/common/errors/app-error';
import type { AppConfigService } from '../../../config/app-config.service';
import { ErrorCode } from '../../../core/common/errors/error-code.enum';
import type { EasypaisaGateway } from './easypaisa.gateway';
import type { JazzCashGateway } from './jazzcash.gateway';
import { MANUAL_GATEWAY, ManualGateway } from './manual.gateway';
import type { PaymentGateway } from './payment-gateway';
import { PaymentGatewayRegistry } from './payment-gateway.registry';

const testMode = { isProduction: false } as AppConfigService;
const production = { isProduction: true } as AppConfigService;

const fake = (key: string): PaymentGateway => ({
  key,
  initiate: () => Promise.resolve({ redirectUrl: 'https://pay.example' }),
  verifyCallback: () => Promise.resolve(null),
  refund: () => Promise.resolve(),
});

describe('PaymentGatewayRegistry', () => {
  it('has the manual gateway by default', () => {
    const registry = new PaymentGatewayRegistry(new ManualGateway(testMode));
    expect(registry.find(MANUAL_GATEWAY)).toBeInstanceOf(ManualGateway);
  });

  it('finds registered adapters and refuses duplicates', () => {
    const registry = new PaymentGatewayRegistry(new ManualGateway(testMode));
    registry.register(fake('TEST'));
    expect(registry.find('TEST')?.key).toBe('TEST');
    expect(() => registry.register(fake('TEST'))).toThrow(/already/);
  });

  it('reports unknown gateways as disabled', () => {
    const registry = new PaymentGatewayRegistry(new ManualGateway(testMode));
    expect(registry.find('JAZZCASH')).toBeUndefined();
    expect(() => registry.get('JAZZCASH')).toThrow(AppError);
  });

  it('registers optional gateways when provided', () => {
    const jc = fake('JAZZCASH');
    const ep = fake('EASYPAISA');
    const registry = new PaymentGatewayRegistry(
      new ManualGateway(testMode),
      jc as unknown as JazzCashGateway,
      ep as unknown as EasypaisaGateway,
    );
    expect(registry.find('JAZZCASH')?.key).toBe('JAZZCASH');
    expect(registry.find('EASYPAISA')?.key).toBe('EASYPAISA');
  });

  it('tells which gateways are configured, without key names', () => {
    const jc = { ...fake('JAZZCASH'), isConfigured: () => false };
    const registry = new PaymentGatewayRegistry(
      new ManualGateway(testMode),
      jc as unknown as JazzCashGateway,
    );
    expect(registry.availability(['MANUAL', 'JAZZCASH', 'EASYPAISA'])).toEqual([
      { key: 'MANUAL', configured: true },
      { key: 'JAZZCASH', configured: false },
      { key: 'EASYPAISA', configured: false },
    ]);
  });
});

describe('ManualGateway', () => {
  const gateway: PaymentGateway = new ManualGateway(testMode);

  it('refuses to start an online payment with GATEWAY_DISABLED', async () => {
    await expect(gateway.initiate({} as Invoice, 100n)).rejects.toMatchObject({
      code: ErrorCode.GATEWAY_DISABLED,
    });
  });

  it('never accepts a callback', async () => {
    await expect(
      gateway.verifyCallback({ headers: {}, body: {}, query: {} }),
    ).resolves.toBeNull();
  });

  it('cannot refund online', async () => {
    await expect(gateway.refund({} as Payment, 100n)).rejects.toBeInstanceOf(
      AppError,
    );
  });

  it('counts as available outside production only', () => {
    expect(new ManualGateway(testMode).isConfigured()).toBe(true);
    expect(new ManualGateway(production).isConfigured()).toBe(false);
  });

  it('production: shown as unavailable and initiating is refused with a friendly message', async () => {
    const registry = new PaymentGatewayRegistry(new ManualGateway(production));
    expect(registry.availability(['MANUAL'])).toEqual([
      { key: 'MANUAL', configured: false },
    ]);
    const refusal = await new ManualGateway(production).initiate().then(
      () => null,
      (error: AppError) => error,
    );
    expect(refusal?.code).toBe(ErrorCode.GATEWAY_DISABLED);
    expect(refusal?.message).toMatch(/school office or upload a payment proof/);
  });
});
