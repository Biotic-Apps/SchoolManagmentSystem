/**
 * Expense categories every school starts with (docs/api/phase4-contract.md §expense-categories).
 * Mirrored by migration 20261208160000_expense_edit_cancel and prisma/seed/demo-procurement.ts.
 */
export const DEFAULT_EXPENSE_CATEGORIES: readonly (readonly [
  string,
  string,
])[] = [
  ['RENT', 'Rent'],
  ['UTILITIES', 'Utilities'],
  ['SUPPLIES', 'Supplies'],
  ['REPAIRS', 'Repairs'],
  ['MAINTENANCE', 'Maintenance'],
  ['TRANSPORT', 'Transport'],
  ['SALARY_OTHER', 'Other salaries'],
  ['OTHER', 'Other'],
];

/** Purchase-order bills are booked to this category (po-billing.service.ts); it cannot be archived. */
export const PO_BILL_CATEGORY = 'SUPPLIES';
