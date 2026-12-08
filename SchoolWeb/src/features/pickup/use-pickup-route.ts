import { useCallback, useState } from "react";
import { useBranchPicker } from "@/features/branches/use-branch-picker";
import { todayIso } from "@/lib/dates";
import { useOpenId, useShowLinked } from "@/lib/use-open-link";
import { useEarlyLeave } from "./api";
import type { EarlyLeave } from "./types";

export type PickupTabId = "early-leave" | "departures" | "persons";

export function usePickupRoute() {
  const picker = useBranchPicker();
  const [date, setDate] = useState(todayIso);
  const [tab, setTab] = useState<PickupTabId>("early-leave");
  // `?open=<earlyLeaveId>` (notification link): jump to that request's day and open it.
  const [linkedId, setLinkedId] = useState<string | null>(null);
  const linked = useEarlyLeave(useOpenId());
  const showLinked = useCallback((item: EarlyLeave) => {
    setDate(item.date);
    setTab("early-leave");
    setLinkedId(item.id);
  }, []);
  useShowLinked(linked.data, showLinked);

  return {
    picker,
    branchId: picker.branchId,
    date,
    setDate,
    tab,
    setTab: (value: string) => setTab(value as PickupTabId),
    showDate: tab !== "persons",
    linkedId,
    clearLinked: () => setLinkedId(null),
  };
}
