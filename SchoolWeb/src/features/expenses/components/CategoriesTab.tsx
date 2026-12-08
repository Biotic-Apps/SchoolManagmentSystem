"use client";

import { Plus } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { Button } from "@/components/ui/Button";
import { useCategoriesTab } from "../use-categories-tab";
import { ArchiveCatalogDialog } from "./ArchiveCatalogDialog";
import { CatalogStatusToggle } from "./CatalogStatusToggle";
import { CategoryFormDialog } from "./CategoryFormDialog";

export function CategoriesTab({ schoolId }: { schoolId: string | null }) {
  const tab = useCategoriesTab(schoolId);
  const { query } = tab;
  const archived = tab.status === "ARCHIVED";

  return (
    <div className="flex flex-col gap-4">
      <SectionHeading
        title="Expense categories for this school"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {tab.canSeeArchived && <CatalogStatusToggle value={tab.status} onChange={tab.changeStatus} />}
            {tab.canAdd && (
              <Button onClick={() => tab.composer.show()}>
                <Plus />
                Add category
              </Button>
            )}
          </div>
        }
      />
      <DataTable
        columns={tab.columns}
        rows={tab.rows}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        emptyTitle={archived ? "No archived categories" : "No categories"}
        emptyDescription={
          archived
            ? "Categories you archive appear here and can be restored."
            : "Categories group expenses such as rent, utilities and repairs."
        }
      />
      {tab.composer.open && (
        <CategoryFormDialog
          schoolId={schoolId}
          category={tab.composer.item ?? undefined}
          onClose={tab.composer.close}
        />
      )}
      <ArchiveCatalogDialog
        item={tab.archiving.item}
        noun="category"
        loading={tab.archivePending}
        onConfirm={tab.confirmArchive}
        onClose={tab.archiving.close}
      />
    </div>
  );
}
