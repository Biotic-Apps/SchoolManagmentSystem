import { NOTIFICATION_CATEGORIES } from "@/features/profile/notification-categories";
import { humanize } from "@/lib/format";

/** Staff and office categories that are not on the personal preferences page. */
const SCHOOL_ONLY_CATEGORIES: { id: string; label: string; hint: string }[] = [
  { id: "EXAM", label: "Exam", hint: "Exam schedules and mark sheets" },
  { id: "RESULT", label: "Result", hint: "Published results and report cards" },
  { id: "FEE", label: "Fee", hint: "Invoices, payments and reminders" },
  { id: "PAYROLL", label: "Payroll", hint: "Payroll runs and payslips" },
  { id: "EXPENSE", label: "Expense", hint: "Recurring expenses ready to review" },
  { id: "INVENTORY", label: "Inventory", hint: "Low-stock alerts" },
  { id: "CERTIFICATE", label: "Certificate", hint: "Certificate requests approved, rejected or issued" },
];

const KNOWN = new Map<string, { label: string; hint: string }>(
  [...NOTIFICATION_CATEGORIES, ...SCHOOL_ONLY_CATEGORIES].map((item) => [
    item.id,
    { label: item.label, hint: item.hint },
  ]),
);

export function categoryLabel(category: string): { label: string; hint: string | null } {
  const known = KNOWN.get(category);
  return known ?? { label: humanize(category), hint: null };
}
