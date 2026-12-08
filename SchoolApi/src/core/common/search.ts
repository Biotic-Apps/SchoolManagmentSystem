/** Case-insensitive `contains` filter for Prisma string columns. */
export function containsInsensitive(search?: string) {
  const term = search?.trim();
  return term ? { contains: term, mode: 'insensitive' as const } : undefined;
}

type InsensitiveFilter = NonNullable<ReturnType<typeof containsInsensitive>>;

/**
 * Multi-word search: every whitespace-separated word must match at least one
 * of the fields `match` builds for it, so "Ali Hassan" finds first name "Ali"
 * + last name "Hassan" (and "Hassan Ali" too). Undefined for a blank search.
 */
export function everyWordMatches<T>(
  search: string | undefined,
  match: (filter: InsensitiveFilter) => T[],
): { AND: { OR: T[] }[] } | undefined {
  const words = search?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words.length === 0) return undefined;
  return {
    AND: words.map((word) => ({
      OR: match({ contains: word, mode: 'insensitive' }),
    })),
  };
}
