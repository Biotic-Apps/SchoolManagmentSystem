"use client";

import { useMemo } from "react";
import type { DataTableColumn } from "@/components/shared/DataTable";
import { DataTable } from "@/components/shared/DataTable";
import { PersonCell } from "@/components/shared/PersonCell";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { useCan } from "@/features/auth/use-can";
import { formatDate } from "@/lib/format";
import { usePendingPickupPersons } from "../api";
import { pickupPersonColumns } from "../pickup-person-columns";
import type { BranchPickupPerson } from "../types";
import { usePickupPersonDecisions } from "../use-pickup-person-decisions";
import { PickupPersonDecisionDialogs } from "./PickupPersonDecisionDialogs";

const studentColumn: DataTableColumn<BranchPickupPerson> = {
  id: "student",
  header: "Student",
  className: "min-w-44",
  cell: (row) => (
    <PersonCell name={row.student.name} caption={[row.classLabel, row.admissionNo].filter(Boolean).join(" · ")} />
  ),
};

const addedColumn: DataTableColumn<BranchPickupPerson> = {
  id: "added",
  header: "Added",
  className: "whitespace-nowrap",
  cell: (row) => formatDate(row.createdAt),
};

/** People parents added in this branch that the office has not checked yet. */
export function PendingPickupPersons({ branchId }: { branchId: string }) {
  const can = useCan();
  const query = usePendingPickupPersons(branchId);
  const decisions = usePickupPersonDecisions();
  const canManage = can("pickup.edit");
  const { show: showVerify } = decisions.verifyTarget;
  const { show: showRevoke } = decisions.revokeTarget;
  const columns = useMemo<DataTableColumn<BranchPickupPerson>[]>(
    () => [
      studentColumn,
      ...pickupPersonColumns(canManage ? { onVerify: showVerify, onRevoke: showRevoke } : null),
      addedColumn,
    ],
    [canManage, showVerify, showRevoke],
  );

  return (
    <section className="flex flex-col gap-3">
      <SectionHeading title="Waiting for verification" />
      <DataTable
        columns={columns}
        rows={query.data}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        skeletonRows={2}
        emptyTitle="Nobody is waiting for verification"
        emptyDescription="People that parents add appear here until the office verifies them."
      />
      <PickupPersonDecisionDialogs decisions={decisions} />
    </section>
  );
}
