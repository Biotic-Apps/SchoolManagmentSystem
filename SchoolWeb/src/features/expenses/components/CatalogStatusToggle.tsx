"use client";

import { SegmentedControl } from "@/components/shared/SegmentedControl";

const OPTIONS = [
  { id: "ACTIVE", name: "Active" },
  { id: "ARCHIVED", name: "Archived" },
];

/** Switches a vendor/category list between active and archived entries. */
export function CatalogStatusToggle({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <SegmentedControl label="Show" options={OPTIONS} value={value} onChange={onChange} />;
}
