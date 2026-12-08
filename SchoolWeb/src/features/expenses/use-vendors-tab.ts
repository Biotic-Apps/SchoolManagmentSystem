import { useMemo } from "react";
import { useCan } from "@/features/auth/use-can";
import { paginationFrom } from "@/lib/pagination";
import { useDialogState } from "@/lib/use-dialog-state";
import { useListState } from "@/lib/use-list-state";
import { vendorColumns } from "./catalog-columns";
import type { CatalogStatus, Vendor } from "./types";
import { useSetVendorStatus, useVendors } from "./vendors-api";

export function useVendorsTab(schoolId: string | null) {
  const can = useCan();
  const list = useListState<{ status: CatalogStatus }>({ status: "ACTIVE" });
  const query = useVendors({ ...list.params, schoolId }, !!schoolId);
  const composer = useDialogState<Vendor>();
  const archiving = useDialogState<Vendor>();
  const setVendorStatus = useSetVendorStatus();
  const canEdit = can("expenses.edit") || can("inventory.edit");
  const canArchive = can("expenses.delete") || can("inventory.delete");

  const columns = useMemo(
    () =>
      vendorColumns({
        onEdit: canEdit ? composer.show : undefined,
        onArchive: canArchive ? archiving.show : undefined,
        onRestore: canArchive ? (row) => setVendorStatus.mutate({ id: row.id, to: "ACTIVE" }) : undefined,
      }),
    [canEdit, canArchive, composer.show, archiving.show, setVendorStatus],
  );

  const confirmArchive = () => {
    if (!archiving.item) return;
    setVendorStatus.mutate({ id: archiving.item.id, to: "ARCHIVED" }, { onSuccess: archiving.close });
  };

  return {
    list,
    query,
    rows: query.data?.data,
    columns,
    pagination: paginationFrom(query.data?.meta, list.setPage),
    composer,
    archiving,
    archivePending: setVendorStatus.isPending,
    confirmArchive,
    status: list.filters.status,
    changeStatus: (next: string) => list.setFilter("status", next as CatalogStatus),
    canAdd: can("expenses.add"),
    canSeeArchived: canArchive,
  };
}
