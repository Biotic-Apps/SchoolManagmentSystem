import { useMemo } from "react";
import { useActiveChild } from "@/features/auth/use-active-child";
import { paginationFrom } from "@/lib/pagination";
import { useListState } from "@/lib/use-list-state";
import { useComplaints } from "./api";
import { complaintColumns } from "./complaint-columns";
import type { ComplaintBox } from "./types";

type ComplaintFilters = { status?: string; category?: string };

export function useComplaintsTab(box: ComplaintBox) {
  const list = useListState<ComplaintFilters>({});
  // Parents: the child picked in the Topbar switcher (complaints about no child stay listed).
  const child = useActiveChild();
  const query = useComplaints({ ...list.params, box, studentId: child?.id });
  const columns = useMemo(() => complaintColumns(), []);

  return {
    list,
    query,
    rows: query.data?.data,
    columns,
    pagination: paginationFrom(query.data?.meta, list.setPage),
  };
}
