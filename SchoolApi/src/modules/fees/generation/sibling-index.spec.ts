import { siblingIndexMap } from './generation-context.service';

const child = (id: string, admitted: string) => ({
  id,
  admissionDate: new Date(admitted),
});

describe('siblingIndexMap', () => {
  const children = [
    child('ali', '2024-04-01'),
    child('zainab', '2025-04-01'),
    child('omar', '2026-04-01'),
    child('ayesha', '2023-04-01'),
  ];
  const links = [
    { studentId: 'ali', guardianId: 'parent1' },
    { studentId: 'zainab', guardianId: 'parent1' },
    { studentId: 'omar', guardianId: 'parent1' },
    { studentId: 'ayesha', guardianId: 'parent2' },
  ];

  it('numbers siblings by admission date; only children get 1', () => {
    const map = siblingIndexMap(
      ['ali', 'zainab', 'omar', 'ayesha'],
      links,
      children,
    );
    expect(Object.fromEntries(map)).toEqual({
      ali: 1,
      zainab: 2,
      omar: 3,
      ayesha: 1,
    });
  });

  it('counts siblings that are not part of this run (re-runs, single class)', () => {
    // Ali was already invoiced; Zainab is still the 2nd child.
    const map = siblingIndexMap(['zainab'], links, children);
    expect(map.get('zainab')).toBe(2);
  });

  it('ignores inactive siblings (not in the active children list)', () => {
    const map = siblingIndexMap(
      ['zainab', 'omar'],
      links,
      children.filter((c) => c.id !== 'ali'),
    );
    expect(map.get('zainab')).toBe(1);
    expect(map.get('omar')).toBe(2);
  });

  it('uses the largest family group and breaks admission ties by id', () => {
    const map = siblingIndexMap(
      ['b', 'a'],
      [
        { studentId: 'a', guardianId: 'mother' },
        { studentId: 'b', guardianId: 'mother' },
        { studentId: 'b', guardianId: 'father' },
      ],
      [child('a', '2024-01-01'), child('b', '2024-01-01')],
    );
    expect(map.get('a')).toBe(1);
    expect(map.get('b')).toBe(2);
  });
});
