"use client";

import { Archive, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { RowActions } from "@/components/shared/RowActions";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { errorMessage } from "@/lib/error-messages";
import { formatDate } from "@/lib/format";
import { useArchiveHrLetterTemplate, useHrLetterTemplates } from "../api";
import { hrLetterTypeLabel } from "../options";
import type { HrLetterTemplate } from "../types";
import { TemplateFormDialog } from "./TemplateFormDialog";

interface TemplatesDialogProps {
  schoolId: string;
  onClose: () => void;
}

type Mode = { kind: "list" } | { kind: "form"; template: HrLetterTemplate | null } | { kind: "archive"; template: HrLetterTemplate };

/** List, create, edit and archive the school's HR letter templates (one dialog open at a time). */
export function TemplatesDialog({ schoolId, onClose }: TemplatesDialogProps) {
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const query = useHrLetterTemplates({ schoolId, status: "ACTIVE", pageSize: 100 });
  const archive = useArchiveHrLetterTemplate();
  const backToList = () => setMode({ kind: "list" });

  if (mode.kind === "form") {
    return <TemplateFormDialog schoolId={schoolId} template={mode.template} onClose={backToList} />;
  }

  if (mode.kind === "archive") {
    return (
      <ConfirmDialog
        open
        onOpenChange={(open) => !open && backToList()}
        title="Archive template?"
        description={`"${mode.template.title}" will no longer be offered when generating letters. Letters already issued stay as they are.`}
        confirmLabel="Archive"
        tone="danger"
        loading={archive.isPending}
        error={archive.error ? errorMessage(archive.error) : null}
        onConfirm={() => archive.mutate(mode.template.id, { onSuccess: backToList })}
      />
    );
  }

  const columns: DataTableColumn<HrLetterTemplate>[] = [
    { id: "title", header: "Title", cell: (t) => <span className="break-words">{t.title}</span> },
    { id: "type", header: "Type", cell: (t) => hrLetterTypeLabel(t.type) },
    { id: "updated", header: "Last changed", cell: (t) => formatDate(t.updatedAt) },
    {
      id: "actions",
      header: "",
      className: "w-12",
      cell: (t) => (
        <RowActions
          label={`Actions for ${t.title}`}
          actions={[
            { id: "edit", label: "Edit", icon: Pencil, onSelect: () => setMode({ kind: "form", template: t }) },
            {
              id: "archive",
              label: "Archive",
              icon: Archive,
              danger: true,
              onSelect: () => {
                archive.reset();
                setMode({ kind: "archive", template: t });
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>HR letter templates</DialogTitle>
          <DialogDescription>Templates are shared by all branches of the school.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setMode({ kind: "form", template: null })}>
            <Plus />
            New template
          </Button>
        </div>
        <DataTable
          columns={columns}
          rows={query.data?.data}
          getRowId={(t) => t.id}
          loading={query.isLoading}
          refreshing={query.isFetching}
          error={query.error}
          onRetry={() => query.refetch()}
          onRowClick={(t) => setMode({ kind: "form", template: t })}
          skeletonRows={3}
          emptyTitle="No templates yet"
          emptyDescription="Create an experience, salary or relieving letter template to start issuing letters."
        />
      </DialogContent>
    </Dialog>
  );
}
