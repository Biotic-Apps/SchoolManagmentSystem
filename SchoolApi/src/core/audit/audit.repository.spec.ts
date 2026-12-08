import { actionFilter, actionWhere } from './audit.repository';

describe('actionFilter', () => {
  it('matches a whole area when the action ends with a dot', () => {
    expect(actionFilter('auth.')).toEqual({ startsWith: 'auth.' });
  });

  it('matches one action exactly', () => {
    expect(actionFilter('user.create')).toEqual({ equals: 'user.create' });
  });

  it('does not filter when no action is given', () => {
    expect(actionFilter(undefined)).toBeUndefined();
    expect(actionFilter('')).toBeUndefined();
  });
});

describe('actionWhere', () => {
  it('filters one action on the column', () => {
    expect(actionWhere('auth.')).toEqual({
      action: { startsWith: 'auth.' },
    });
  });

  it('matches any of several comma-separated areas', () => {
    expect(actionWhere('payment., payments.')).toEqual({
      OR: [
        { action: { startsWith: 'payment.' } },
        { action: { startsWith: 'payments.' } },
      ],
    });
  });

  it('does not filter when empty', () => {
    expect(actionWhere(undefined)).toEqual({});
    expect(actionWhere(' , ')).toEqual({});
  });
});
