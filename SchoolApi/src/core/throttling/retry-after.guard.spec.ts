import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ThrottlerException,
  type ThrottlerLimitDetail,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import { RetryAfterThrottlerGuard } from './retry-after.guard';

class Probe extends RetryAfterThrottlerGuard {
  fail(context: ExecutionContext, detail: ThrottlerLimitDetail) {
    return this.throwThrottlingException(context, detail);
  }
}

describe('RetryAfterThrottlerGuard', () => {
  it('sends a standard Retry-After header with the 429', async () => {
    const res = { header: jest.fn() };
    const context = {
      switchToHttp: () => ({ getRequest: () => ({}), getResponse: () => res }),
    } as unknown as ExecutionContext;
    const guard = new Probe(
      { throttlers: [] },
      {} as ThrottlerStorage,
      new Reflector(),
    );
    await expect(
      guard.fail(context, {
        totalHits: 11,
        timeToExpire: 42,
        isBlocked: true,
        timeToBlockExpire: 42,
        ttl: 60_000,
        limit: 10,
        key: 'k',
        tracker: 't',
      }),
    ).rejects.toBeInstanceOf(ThrottlerException);
    expect(res.header).toHaveBeenCalledWith('Retry-After', 42);
  });
});
