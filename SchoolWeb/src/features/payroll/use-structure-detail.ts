import { useCan } from "@/features/auth/use-can";
import { currentPeriod } from "@/lib/period";
import { useDialogState } from "@/lib/use-dialog-state";
import { useSalaryStructure } from "./structure-api";

export function useStructureDetail(staffId: string | null) {
  const can = useCan();
  const query = useSalaryStructure(staffId);
  const edit = useDialogState<true>();
  const history = query.data?.history ?? [];
  // A structure dated after this month is coming, not "earlier".
  const thisMonth = currentPeriod();
  const isUpcoming = (from: string) => from.slice(0, 7) > thisMonth;
  return {
    query,
    current: query.data?.current ?? null,
    /** Oldest first: the next change on top. */
    upcoming: history.filter((s) => isUpcoming(s.effectiveFrom)).reverse(),
    history: history.filter((s) => !isUpcoming(s.effectiveFrom)),
    canEdit: can("payroll.edit"),
    edit,
  };
}
