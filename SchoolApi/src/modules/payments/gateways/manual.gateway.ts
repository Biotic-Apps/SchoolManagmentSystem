import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../../config/app-config.service';
import { AppError } from '../../../core/common/errors/app-error';
import { ErrorCode } from '../../../core/common/errors/error-code.enum';
import type {
  GatewayInitiateResult,
  PaymentGateway,
  VerifiedGatewayPayment,
} from './payment-gateway';

export const MANUAL_GATEWAY = 'MANUAL';

const disabled = () =>
  new AppError(
    ErrorCode.GATEWAY_DISABLED,
    'Online payment is not available; pay at the school office or upload a proof',
  );

const productionRefusal = () =>
  new AppError(
    ErrorCode.GATEWAY_DISABLED,
    'Online payment is not set up for this school yet. Please pay at the school office or upload a payment proof.',
  );

/**
 * "Manual confirmation (testing)" counts as an available gateway only when the
 * server is not in production (NODE_ENV development/test, as in CI). It never
 * takes real money.
 */
export const manualGatewayAvailable = (isProduction: boolean): boolean =>
  !isProduction;

/** Default adapter: no online payment; money comes in at the counter or by proof. */
@Injectable()
export class ManualGateway implements PaymentGateway {
  readonly key = MANUAL_GATEWAY;

  constructor(private readonly config: AppConfigService) {}

  /** Production: shown as unavailable in branch settings and never offered to parents. */
  isConfigured(): boolean {
    return manualGatewayAvailable(this.config.isProduction);
  }

  initiate(): Promise<GatewayInitiateResult> {
    return Promise.reject(
      this.isConfigured() ? disabled() : productionRefusal(),
    );
  }

  verifyCallback(): Promise<VerifiedGatewayPayment | null> {
    return Promise.resolve(null);
  }

  refund(): Promise<void> {
    return Promise.reject(disabled());
  }
}
