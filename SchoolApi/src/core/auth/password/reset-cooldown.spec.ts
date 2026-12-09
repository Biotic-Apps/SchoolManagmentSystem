import { resetCooldownActive } from './reset-cooldown';

const NOW = new Date('2026-12-09T10:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe('resetCooldownActive (audit S13)', () => {
  it('allows the first reset message', () => {
    expect(resetCooldownActive([], NOW)).toBe(false);
  });

  it('blocks a second message within a minute', () => {
    expect(resetCooldownActive([ago(30_000)], NOW)).toBe(true);
  });

  it('allows another message after a minute', () => {
    expect(resetCooldownActive([ago(61_000)], NOW)).toBe(false);
  });

  it('blocks the sixth message within an hour', () => {
    const five = [5, 15, 25, 35, 45].map((m) => ago(m * 60_000));
    expect(resetCooldownActive(five, NOW)).toBe(true);
    expect(resetCooldownActive(five.slice(1), NOW)).toBe(false);
  });
});
