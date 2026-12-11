"use client";

import { useMemo } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { Button } from "@/components/ui/Button";
import { feeHeadColumns } from "../../fee-head-columns";
import type { FeeStructureTab } from "../../use-fee-structure-tab";

export function FeeHeadsSection({ tab }: { tab: FeeStructureTab }) {
  const { canEdit, headDialog, archiveHeadDialog, headStatus } = tab;
  const { show: showHead } = headDialog;
  const { show: showArchive } = archiveHeadDialog;
  const { mutate: setHeadStatus } = headStatus;
  const columns = useMemo(
    () =>
      feeHeadColumns({
        canEdit,
        onEdit: (head) => showHead(head),
        onArchive: (head) => showArchive(head),
        onRestore: (head) => setHeadStatus({ id: head.id, archive: false }),
      }),
    [canEdit, showHead, showArchive, setHeadStatus],
  );
  const archiving = archiveHeadDialog.item;
  return (
    <section className="flex flex-col gap-3">
      <SectionHeading
        title="Fee heads"
        actions={
          tab.canAdd && (
            <Button size="sm" onClick={() => headDialog.show(null)} disabled={!tab.schoolId}>
              <Plus />
              Add fee head
            </Button>
          )
        }
      />
      <DataTable
        columns={columns}
        rows={tab.heads.data}
        getRowId={(row) => row.id}
        loading={tab.heads.isLoading}
        error={tab.heads.error}
        onRetry={() => tab.heads.refetch()}
        skeletonRows={3}
        emptyTitle="No fee heads yet"
        emptyDescription="Fee heads such as Tuition or Transport are shared by every branch of the school."
      />
      <ConfirmDialog
        open={archiveHeadDialog.open}
        onOpenChange={(open) => !open && archiveHeadDialog.close()}
        title="Archive this fee head?"
        description={`${archiving?.name ?? "This fee head"} will no longer be offered for fee plans, one-off invoices or concessions. Invoices already made keep it. A head still used by a fee plan cannot be archived.`}
        confirmLabel="Archive"
        tone="danger"
        loading={headStatus.isPending}
        onConfirm={() =>
          archiving &&
          setHeadStatus({ id: archiving.id, archive: true }, { onSuccess: () => archiveHeadDialog.close() })
        }
      />
    </section>
  );
}
