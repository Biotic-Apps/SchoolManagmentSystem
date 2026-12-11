import { sectionChangeMode, type SectionChangeInput } from './section-change';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function input(
  overrides: Partial<SectionChangeInput> = {},
): SectionChangeInput {
  return {
    current: { sectionId: 'b', startDate: day('2026-09-01') },
    targetSectionId: 'a',
    effective: day('2026-12-10'),
    today: day('2026-12-11'),
    ...overrides,
  };
}

const errorOf = (fn: () => unknown) => {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as Error).message;
  }
};

describe('sectionChangeMode', () => {
  it('moves (keeping history) when the change starts after the enrollment', () => {
    expect(sectionChangeMode(input())).toBe('MOVE');
    expect(sectionChangeMode(input({ effective: day('2026-12-11') }))).toBe(
      'MOVE',
    );
  });

  it('corrects in place on the first day or for a roll number only', () => {
    expect(sectionChangeMode(input({ effective: day('2026-09-01') }))).toBe(
      'CORRECT',
    );
    expect(sectionChangeMode(input({ targetSectionId: 'b', rollNo: 7 }))).toBe(
      'CORRECT',
    );
  });

  it('refuses the same section without a roll number', () => {
    expect(
      errorOf(() => sectionChangeMode(input({ targetSectionId: 'b' }))),
    ).toBe('Student is already in this section');
  });

  it('refuses dates before the enrollment or in the future', () => {
    expect(
      errorOf(() => sectionChangeMode(input({ effective: day('2026-08-31') }))),
    ).toMatch(/before the enrollment start/);
    expect(
      errorOf(() => sectionChangeMode(input({ effective: day('2026-12-12') }))),
    ).toMatch(/cannot be in the future/);
  });
});
