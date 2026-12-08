import { useMemo, useState } from "react";
import { useCan } from "@/features/auth/use-can";
import { useDialogState } from "@/lib/use-dialog-state";
import { categoryColumns } from "./catalog-columns";
import { useExpenseCategories, useSetExpenseCategoryStatus } from "./categories-api";
import type { CatalogStatus, ExpenseCategory } from "./types";

/** Categories are shared by every branch of a school. */
export function useCategoriesTab(schoolId: string | null) {
  const can = useCan();
  const canArchive = can("expenses.delete");
  const canEdit = can("expenses.edit");
  const [status, setStatus] = useState<CatalogStatus>("ACTIVE");
  const showArchived = canArchive && status === "ARCHIVED";
  const query = useExpenseCategories(schoolId, showArchived);
  const composer = useDialogState<ExpenseCategory>();
  const archiving = useDialogState<ExpenseCategory>();
  const setCategoryStatus = useSetExpenseCategoryStatus();

  const columns = useMemo(
    () =>
      categoryColumns({
        onEdit: canEdit ? composer.show : undefined,
        onArchive: canArchive ? archiving.show : undefined,
        onRestore: canArchive ? (row) => setCategoryStatus.mutate({ id: row.id, to: "ACTIVE" }) : undefined,
      }),
    [canEdit, canArchive, composer.show, archiving.show, setCategoryStatus],
  );

  const rows = useMemo(
    () => (showArchived ? query.data?.filter((row) => row.status === "ARCHIVED") : query.data),
    [query.data, showArchived],
  );

  const confirmArchive = () => {
    if (!archiving.item) return;
    setCategoryStatus.mutate({ id: archiving.item.id, to: "ARCHIVED" }, { onSuccess: archiving.close });
  };

  return {
    query,
    rows,
    columns,
    composer,
    archiving,
    archivePending: setCategoryStatus.isPending,
    confirmArchive,
    status,
    changeStatus: (next: string) => setStatus(next as CatalogStatus),
    canAdd: can("expenses.add") && !!schoolId,
    canSeeArchived: canArchive,
  };
}
