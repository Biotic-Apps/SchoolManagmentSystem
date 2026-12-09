import { credentialTracker, callerTracker, ipTracker } from './request-tracker';

describe('throttler trackers', () => {
  // Stand-in verifier: only "good-*" tokens carry a valid signature.
  const tracker = callerTracker((token) =>
    Promise.resolve(token.startsWith('good-') ? `user-${token}` : undefined),
  );

  it('tracks anonymous callers by req.ip', async () => {
    expect(await tracker({ ip: '203.0.113.7', headers: {} })).toBe(
      'ip:203.0.113.7',
    );
    expect(ipTracker({ ip: '203.0.113.7' })).toBe('ip:203.0.113.7');
  });

  it('tracks verified callers by their subject', async () => {
    const a = await tracker({
      ip: '203.0.113.7',
      headers: { authorization: 'Bearer good-a' },
    });
    const b = await tracker({
      ip: '203.0.113.7',
      headers: { authorization: 'Bearer good-b' },
    });
    expect(a).toBe('usr:user-good-a');
    expect(a).not.toBe(b);
  });

  it('keys forged or expired tokens by IP, so random bearers share one budget (audit S9)', async () => {
    const forged = callerTracker(() => Promise.reject(new Error('bad sig')));
    expect(
      await forged({
        ip: '203.0.113.7',
        headers: { authorization: 'Bearer random-1' },
      }),
    ).toBe('ip:203.0.113.7');
    expect(
      await tracker({
        ip: '203.0.113.7',
        headers: { authorization: 'Bearer random-2' },
      }),
    ).toBe('ip:203.0.113.7');
  });

  it('ignores non-bearer authorization headers', async () => {
    expect(
      await tracker({
        ip: '198.51.100.1',
        headers: { authorization: 'Basic x' },
      }),
    ).toBe('ip:198.51.100.1');
  });
});

describe('credentialTracker', () => {
  it('splits the credential budget per account, case-insensitively', () => {
    const a = credentialTracker({
      ip: '203.0.113.7',
      body: { identifier: 'A@x.pk' },
    });
    const a2 = credentialTracker({
      ip: '203.0.113.7',
      body: { identifier: ' a@x.pk ' },
    });
    const b = credentialTracker({
      ip: '203.0.113.7',
      body: { identifier: 'b@x.pk' },
    });
    expect(a).toBe(a2);
    expect(a).not.toBe(b);
    expect(a.startsWith('ip:203.0.113.7:acct:')).toBe(true);
    expect(a).not.toContain('a@x.pk');
  });

  it('falls back to the IP without an account field', () => {
    expect(
      credentialTracker({ ip: '203.0.113.7', body: { refreshToken: 'x' } }),
    ).toBe('ip:203.0.113.7');
    expect(credentialTracker({ ip: '203.0.113.7' })).toBe('ip:203.0.113.7');
  });
});
