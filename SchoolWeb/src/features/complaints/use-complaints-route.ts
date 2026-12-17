import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/features/auth/session-context";
import { useCan } from "@/features/auth/use-can";
import { useDialogState } from "@/lib/use-dialog-state";
import type { ComplaintBox } from "./types";

/** Roles that see every complaint in their scope; others hold complaints.view only for the menu. */
const BRANCH_WIDE_ROLES = new Set(["PRINCIPAL", "SUPER_ADMIN", "COORDINATOR", "HEAD_TEACHER"]);

export interface OpenComplaint {
  id: string;
  box: ComplaintBox;
}

export function useComplaintsRoute() {
  const can = useCan();
  const role = useSession().session?.activeRole ?? "";
  // Staff work from "Assigned to me" (live QA: they landed on an empty "My complaints"); parents only file.
  const boxes: ComplaintBox[] = role === "PARENT" ? ["mine"] : ["assigned", "mine"];
  if (can("complaints.view") && BRANCH_WIDE_ROLES.has(role)) boxes.push("all");
  // Branch managers oversee every complaint (live QA: escalated ones sat unseen in "All").
  const defaultBox = boxes.includes("all") ? "all" : boxes[0];

  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // `?tab=all` (dashboard tiles) opens the branch-wide list when the role has it.
  const [box, setBox] = useState<ComplaintBox | null>(() => params.get("tab") as ComplaintBox | null);
  // The session may load after the first render, so an unset or unknown tab follows the role's default.
  const activeBox = box && boxes.includes(box) ? box : defaultBox;
  // `?open=<complaintId>` (notification deep link) opens that complaint.
  const [open, setOpen] = useState<OpenComplaint | null>(() => {
    const id = params.get("open");
    return id ? { id, box: activeBox } : null;
  });
  const form = useDialogState<true>();

  return {
    boxes,
    box: activeBox,
    setBox: (value: string) => setBox(value as ComplaintBox),
    open,
    openComplaint: (id: string) => setOpen({ id, box: activeBox }),
    closeComplaint: () => {
      setOpen(null);
      if (params.get("open")) router.replace(pathname, { scroll: false });
    },
    form,
  };
}
