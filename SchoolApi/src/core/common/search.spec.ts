import { containsInsensitive, everyWordMatches } from './search';

const fields = (word: ReturnType<typeof containsInsensitive>) => [
  { firstName: word },
  { lastName: word },
];

describe('everyWordMatches', () => {
  it('is undefined for a blank search', () => {
    expect(everyWordMatches(undefined, fields)).toBeUndefined();
    expect(everyWordMatches('   ', fields)).toBeUndefined();
  });

  it('requires every word of a full name to match some field', () => {
    expect(everyWordMatches('  Ali   Hassan ', fields)).toEqual({
      AND: [
        {
          OR: [
            { firstName: { contains: 'Ali', mode: 'insensitive' } },
            { lastName: { contains: 'Ali', mode: 'insensitive' } },
          ],
        },
        {
          OR: [
            { firstName: { contains: 'Hassan', mode: 'insensitive' } },
            { lastName: { contains: 'Hassan', mode: 'insensitive' } },
          ],
        },
      ],
    });
  });

  it('keeps a single word as one condition', () => {
    expect(everyWordMatches('QA-0001', fields)?.AND).toHaveLength(1);
  });
});
