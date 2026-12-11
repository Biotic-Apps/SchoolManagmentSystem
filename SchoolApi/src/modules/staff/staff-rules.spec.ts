import { parseDate } from '../../core/common/dates';
import {
  assertJoinDate,
  auditView,
  MAX_JOIN_DAYS_AHEAD,
} from './staff.service';
import type { StaffDetailDto } from './dto/staff.dto';

describe('assertJoinDate', () => {
  const today = parseDate('2026-12-10');

  it('accepts past days and a start up to the limit ahead', () => {
    expect(() => assertJoinDate('2026-04-01', today)).not.toThrow();
    expect(() => assertJoinDate('2027-01-01', today)).not.toThrow();
    expect(MAX_JOIN_DAYS_AHEAD).toBe(180);
    expect(() => assertJoinDate('2027-06-08', today)).not.toThrow();
  });

  it('refuses a join date years ahead (typo)', () => {
    expect(() => assertJoinDate('2031-01-01', today)).toThrow(
      /at most 180 days from today/,
    );
  });
});

describe('auditView', () => {
  it('drops the signed photo link and the sign-in copy of email/phone', () => {
    const detail = {
      id: 's1',
      name: 'Naveed',
      email: 'n@x.pk',
      phone: '+923001234567',
      photoUrl: '/files/f1/content?sig=abc',
      login: { email: 'n@x.pk', phone: '+923001234567' },
      documents: [],
    } as unknown as StaffDetailDto;
    expect(auditView(detail)).toEqual({
      id: 's1',
      name: 'Naveed',
      email: 'n@x.pk',
      phone: '+923001234567',
    });
  });
});
