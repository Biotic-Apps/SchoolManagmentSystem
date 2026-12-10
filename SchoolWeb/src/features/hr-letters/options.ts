import type { Option } from "@/components/shared/OptionSelect";
import type { HrLetterType } from "./types";

export const HR_LETTER_TYPE_OPTIONS: (Option & { id: HrLetterType })[] = [
  { id: "EXPERIENCE", name: "Experience" },
  { id: "SALARY_CERTIFICATE", name: "Salary certificate" },
  { id: "RELIEVING", name: "Relieving" },
  { id: "CUSTOM", name: "Custom" },
];

export function hrLetterTypeLabel(type: string): string {
  return HR_LETTER_TYPE_OPTIONS.find((o) => o.id === type)?.name ?? type;
}

/** Placeholders the API fills when a letter is generated (hr-letter-text.ts in SchoolApi). */
export const HR_LETTER_PLACEHOLDERS: { key: string; help: string }[] = [
  { key: "staffName", help: "Staff member name" },
  { key: "designation", help: "Designation, e.g. Teacher" },
  { key: "employeeNo", help: "Employee number" },
  { key: "joiningDate", help: "Joining date, e.g. 01-Apr-2026" },
  { key: "salary", help: "Current monthly gross salary, e.g. Rs 50,000.00" },
  { key: "schoolName", help: "School name" },
  { key: "branchName", help: "Branch name" },
  { key: "today", help: "Issue date" },
  { key: "effectiveDate", help: "Effective date chosen when generating" },
];

const KNOWN = new Set(HR_LETTER_PLACEHOLDERS.map((p) => p.key));

/** Distinct `{{names}}` the letter cannot fill. */
export function unknownPlaceholders(body: string): string[] {
  const unknown = new Set<string>();
  for (const match of body.matchAll(/\{\{\s*(\w+)\s*\}\}/g)) {
    if (!KNOWN.has(match[1])) unknown.add(match[1]);
  }
  return [...unknown];
}
