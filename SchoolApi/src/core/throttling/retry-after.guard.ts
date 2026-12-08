import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';

/**
 * ThrottlerGuard that also sends the standard `Retry-After` header on a 429.
 * The library only names it after the throttler (`Retry-After-auth`), which
 * clients and proxies do not recognise.
 */
@Injectable()
export class RetryAfterThrottlerGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const { res } = this.getRequestResponse(context);
    const seconds = Math.max(1, Math.ceil(detail.timeToBlockExpire));
    this.setResponseHeader(res, 'Retry-After', seconds);
    return super.throwThrottlingException(context, detail);
  }
}
