import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/DataTable";
import { RowActions } from "@/components/shared/RowActions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FEE_HEAD_KIND_OPTIONS } from "./structure-options";
import type { FeeHead } from "./types";

interface FeeHeadHandlers {
  canEdit: boolean;
  onEdit: (head: FeeHead) => void;
  onArchive: (head: FeeHead) => void;
  onRestore: (head: FeeHead) => void;
}

export function feeHeadColumns({ canEdit, onEdit, onArchive, onRestore }: FeeHeadHandlers): DataTableColumn<FeeHead>[] {
  return [
    { id: "code", header: "Code", className: "whitespace-nowrap font-medium", cell: (row) => row.code },
    { id: "name", header: "Name", className: "min-w-40", cell: (row) => row.name },
    {
      id: "kind",
      header: "Kind",
      className: "whitespace-nowrap",
      cell: (row) => FEE_HEAD_KIND_OPTIONS.find((option) => option.id === row.kind)?.name ?? row.kind,
    },
    {
      id: "refundable",
      header: "Refundable",
      className: "whitespace-nowrap",
      cell: (row) => (row.refundable ? "Yes" : "No"),
    },
    {
      id: "status",
      header: "Status",
      className: "whitespace-nowrap",
      cell: (row) => (row.system ? <span className="text-caption text-fg-muted">Automatic</span> : <StatusBadge status={row.status ?? "ACTIVE"} />),
    },
    {
      id: "actions",
      header: "",
      className: "w-12",
      cell: (row) => {
        const archived = row.status === "ARCHIVED";
        const editable = canEdit && !row.system;
        return (
          <RowActions
            label={`Actions for ${row.name}`}
            actions={[
              { id: "edit", label: "Edit", icon: Pencil, onSelect: () => onEdit(row), hidden: !editable || archived },
              { id: "archive", label: "Archive", icon: Archive, danger: true, onSelect: () => onArchive(row), hidden: !editable || archived },
              { id: "restore", label: "Restore", icon: ArchiveRestore, onSelect: () => onRestore(row), hidden: !editable || !archived },
            ]}
          />
        );
      },
    },
  ];
}
