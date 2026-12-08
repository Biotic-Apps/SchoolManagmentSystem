"use client";

import { useState } from "react";
import { BookCheck, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionScopeBar } from "@/features/classes/components/SectionScopeBar";
import { useSectionScope } from "@/features/classes/use-section-scope";
import { useSession } from "@/features/auth/session-context";
import { useCan } from "@/features/auth/use-can";
import { useDialogState } from "@/lib/use-dialog-state";
import { useArchiveHomework, useHomeworkList } from "../api";
import { HomeworkCard } from "./HomeworkCard";
import { AssignHomeworkDialog } from "./AssignHomeworkDialog";
import { SubmissionsPanel } from "./SubmissionsPanel";
import type { Homework } from "../types";

export function HomeworkStaffPage() {
  const scope = useSectionScope();
  const [showAssign, setShowAssign] = useState(false);
  const [selectedHw, setSelectedHw] = useState<Homework | null>(null);
  const can = useCan();
  const userId = useSession().session?.user.id;
  const removeDialog = useDialogState<Homework>();
  const remove = useArchiveHomework();
  // The API lets homework.delete remove any, and a teacher (homework.edit) only what they set.
  const canRemove = (hw: Homework) =>
    hw.status === "ACTIVE" && (can("homework.delete") || (can("homework.edit") && hw.assignedBy.id === userId));

  const query = useHomeworkList(
    { sectionId: scope.sectionId ?? undefined },
    !!scope.sectionId,
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Homework Submissions"
        description="Assign homework, view submissions and grade them."
        actions={
          scope.sectionId ? (
            <Button variant="primary" onClick={() => setShowAssign(true)}>
              <Plus />
              Assign homework
            </Button>
          ) : undefined
        }
      />
      <SectionScopeBar scope={scope} />

      {scope.isLoading && <Skeleton className="h-64 w-full" />}
      {!scope.isLoading && !scope.sectionId && (
        <Card>
          <EmptyState title="Select a section" description="Pick a class section above to manage homework." />
        </Card>
      )}

      {query.isLoading && <Skeleton className="h-48 w-full" />}
      {!!query.error && (
        <Card>
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        </Card>
      )}
      {query.data && query.data.length === 0 && (
        <Card>
          <EmptyState
            icon={BookCheck}
            title="No homework yet"
            description="Assign homework to this section using the button above."
          />
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {query.data?.map((hw) => (
          <HomeworkCard
            key={hw.id}
            homework={hw}
            onSelect={() => setSelectedHw(hw)}
            onDelete={canRemove(hw) ? () => removeDialog.show(hw) : undefined}
          />
        ))}
      </div>

      {showAssign && scope.sectionId && (
        <AssignHomeworkDialog
          open={showAssign}
          onOpenChange={setShowAssign}
          sectionId={scope.sectionId}
        />
      )}

      <ConfirmDialog
        open={removeDialog.open}
        onOpenChange={removeDialog.onOpenChange}
        title="Delete homework?"
        description={
          removeDialog.item
            ? `"${removeDialog.item.title}" is archived: the class and parents no longer see it. Submissions already made are kept.`
            : undefined
        }
        confirmLabel="Delete homework"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => removeDialog.item && remove.mutate(removeDialog.item.id, { onSuccess: removeDialog.close })}
      />

      {selectedHw && (
        <SubmissionsPanel
          homework={selectedHw}
          open={!!selectedHw}
          onClose={() => setSelectedHw(null)}
        />
      )}
    </div>
  );
}
