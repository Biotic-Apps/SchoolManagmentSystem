import { useMemo } from "react";
import { useCan } from "@/features/auth/use-can";
import { paginationFrom } from "@/lib/pagination";
import { useDialogState } from "@/lib/use-dialog-state";
import { useListState } from "@/lib/use-list-state";
import { incomeColumns } from "./income-columns";
import { useDeleteIncome, useIncomeList } from "./income-api";
import type { Income } from "./types";
import { useIncomeLookups } from "./use-income-lookups";

type IncomeFilters = { categoryId?: string; from?: string; to?: string };

export function useIncomeTab(branchId: string | null, schoolId: string | null) {
  const can = useCan();
  const list = useListState<IncomeFilters>({});
  const query = useIncomeList({ ...list.params, branchId }, !!branchId);
  const lookups = useIncomeLookups(schoolId);
  const composer = useDialogState<Income>();
  const deleting = useDialogState<Income>();
  const remove = useDeleteIncome();
  const canEdit = can("expenses.add") || can("expenses.edit");
  const canDelete = can("expenses.delete");

  const columns = useMemo(
    () =>
      incomeColumns(lookups, {
        onEdit: canEdit ? composer.show : undefined,
        onDelete: canDelete ? deleting.show : undefined,
      }),
    [lookups, canEdit, canDelete, composer.show, deleting.show],
  );

  const confirmDelete = (reason: string) => {
    if (!deleting.item) return;
    remove.mutate({ id: deleting.item.id, reason }, { onSuccess: deleting.close });
  };

  return {
    list,
    query,
    rows: query.data?.data,
    columns,
    lookups,
    pagination: paginationFrom(query.data?.meta, list.setPage),
    composer,
    deleting,
    deletePending: remove.isPending,
    deleteError: remove.error,
    confirmDelete,
  };
}
