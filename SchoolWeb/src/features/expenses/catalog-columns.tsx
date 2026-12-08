import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/DataTable";
import { RowActions } from "@/components/shared/RowActions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { textOrDash } from "@/lib/format";
import type { CatalogStatus, ExpenseCategory, Vendor } from "./types";

/** Edit / archive / restore of a vendor or category; each is hidden when its handler is missing. */
export interface CatalogRowHandlers<T> {
  onEdit?: (row: T) => void;
  onArchive?: (row: T) => void;
  onRestore?: (row: T) => void;
}

export function catalogNameCell(name: string, status: CatalogStatus | undefined) {
  return (
    <span className="flex items-center gap-2">
      <span className="font-medium">{name}</span>
      {status === "ARCHIVED" && <StatusBadge status="ARCHIVED" />}
    </span>
  );
}

export function catalogActionsColumn<T extends { id: string; status?: CatalogStatus }>(
  handlers: CatalogRowHandlers<T>,
  label: (row: T) => string,
  canArchive: (row: T) => boolean = () => true,
): DataTableColumn<T> {
  return {
    id: "actions",
    header: "",
    className: "w-12",
    cell: (row) => {
      const archived = row.status === "ARCHIVED";
      return (
        <RowActions
          label={`Actions for ${label(row)}`}
          actions={[
            { id: "edit", label: "Edit", icon: Pencil, onSelect: () => handlers.onEdit?.(row), hidden: !handlers.onEdit },
            {
              id: "archive",
              label: "Archive",
              icon: Archive,
              danger: true,
              onSelect: () => handlers.onArchive?.(row),
              hidden: !handlers.onArchive || archived || !canArchive(row),
            },
            {
              id: "restore",
              label: "Restore",
              icon: ArchiveRestore,
              onSelect: () => handlers.onRestore?.(row),
              hidden: !handlers.onRestore || !archived,
            },
          ]}
        />
      );
    },
  };
}

export function vendorColumns(handlers: CatalogRowHandlers<Vendor> = {}): DataTableColumn<Vendor>[] {
  return [
    { id: "name", header: "Vendor", className: "min-w-40", cell: (row) => catalogNameCell(row.name, row.status) },
    { id: "contact", header: "Contact person", className: "min-w-32", cell: (row) => textOrDash(row.contactPerson) },
    { id: "phone", header: "Phone", className: "whitespace-nowrap", cell: (row) => textOrDash(row.phone) },
    { id: "email", header: "Email", className: "min-w-40", cell: (row) => textOrDash(row.email) },
    { id: "ntn", header: "NTN", className: "whitespace-nowrap tabular-nums", cell: (row) => textOrDash(row.ntn) },
    catalogActionsColumn(handlers, (row) => row.name),
  ];
}

/** Purchase-order bills are booked to SUPPLIES, so it cannot be archived (API 409). */
export const PO_BILL_CATEGORY = "SUPPLIES";

export function categoryColumns(handlers: CatalogRowHandlers<ExpenseCategory> = {}): DataTableColumn<ExpenseCategory>[] {
  return [
    { id: "name", header: "Category", className: "min-w-40", cell: (row) => catalogNameCell(row.name, row.status) },
    { id: "code", header: "Code", className: "whitespace-nowrap", cell: (row) => textOrDash(row.code) },
    catalogActionsColumn(handlers, (row) => row.name, (row) => row.code !== PO_BILL_CATEGORY),
  ];
}
