import { useMemo, useState } from "react";
import type { DataTableColumn } from "@/components/shared/DataTable";
import { useCan } from "@/features/auth/use-can";
import { catalogActionsColumn, catalogNameCell, type CatalogRowHandlers } from "@/features/expenses/catalog-columns";
import type { CatalogStatus } from "@/features/expenses/types";
import { textOrDash } from "@/lib/format";
import { useDialogState } from "@/lib/use-dialog-state";
import { useIncomeCategories, useSetIncomeCategoryStatus } from "./categories-api";
import type { IncomeCategory } from "./types";

function incomeCategoryColumns(handlers: CatalogRowHandlers<IncomeCategory>): DataTableColumn<IncomeCategory>[] {
  return [
    { id: "name", header: "Category", className: "min-w-40", cell: (row) => catalogNameCell(row.name, row.status) },
    { id: "code", header: "Code", className: "whitespace-nowrap", cell: (row) => textOrDash(row.code) },
    catalogActionsColumn(handlers, (row) => row.name),
  ];
}

export function useIncomeCategoriesTab(schoolId: string | null) {
  const can = useCan();
  const canArchive = can("expenses.delete");
  const canEdit = can("expenses.edit");
  const [status, setStatus] = useState<CatalogStatus>("ACTIVE");
  const showArchived = canArchive && status === "ARCHIVED";
  const query = useIncomeCategories(schoolId, showArchived);
  const composer = useDialogState<IncomeCategory>();
  const archiving = useDialogState<IncomeCategory>();
  const setCategoryStatus = useSetIncomeCategoryStatus();

  const columns = useMemo(
    () =>
      incomeCategoryColumns({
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
