"use client";

import { Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useFamilyChallan, type FamilyChallanInput } from "../../family-challan-api";

interface FamilyChallanButtonProps {
  /** Optional: only this branch's invoices. */
  branchId?: string | null;
  /** Guardian ID for guardian-scoped challan (staff). */
  guardianId?: string;
  /** Specific student IDs (a parent's children). */
  studentIds?: string[];
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm";
}

/** Downloads one PDF with the bank challans of all open invoices of a family. */
export function FamilyChallanButton({
  branchId,
  guardianId,
  studentIds,
  variant = "secondary",
  size,
}: FamilyChallanButtonProps) {
  const mutation = useFamilyChallan();

  const onClick = () => {
    const input: FamilyChallanInput = {};
    if (branchId) input.branchId = branchId;
    if (guardianId) input.guardianId = guardianId;
    else input.studentIds = studentIds ?? [];
    mutation.mutate(input);
  };

  return (
    <Button variant={variant} size={size} loading={mutation.isPending} onClick={onClick}>
      <Users />
      Download family challan
    </Button>
  );
}
