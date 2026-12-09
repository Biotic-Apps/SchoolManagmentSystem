/**
 * Scope pickers above a page's tabs. Phones: two compact columns (an odd last picker spans the row) so the list
 * is not pushed down by a stack of full-width selects. From `md` up: one wrapping row.
 */
export const SCOPE_ROW =
  "grid grid-cols-2 gap-2 [&>*]:min-w-0 [&>*:last-child:nth-child(odd)]:col-span-2 " +
  "md:flex md:flex-wrap md:items-center md:gap-3";
