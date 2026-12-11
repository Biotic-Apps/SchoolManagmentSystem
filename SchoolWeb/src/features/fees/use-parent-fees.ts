import { useMemo } from "react";
import { useActiveChild } from "@/features/auth/use-active-child";
import { useSession } from "@/features/auth/session-context";
import { useDialogState } from "@/lib/use-dialog-state";
import { useFeeSummary } from "./ledger-api";
import { useChildInvoices, useChildProofs } from "./parent-api";
import { parentInvoiceColumns } from "./parent-invoice-columns";
import { proofColumns } from "./proof-columns";
import type { Invoice } from "./types";

/** PARENT: fees of the child picked in the Topbar. */
export function useParentFees() {
  const child = useActiveChild();
  const { session } = useSession();
  // All verified children: the family challan prints every child's open invoices.
  const familyStudentIds = session?.activeRole === "PARENT" ? session.children.map((c) => c.id) : [];
  const studentId = child?.id ?? null;
  const summary = useFeeSummary(studentId);
  const invoices = useChildInvoices(studentId);
  const proofs = useChildProofs(studentId);

  const invoiceColumns = useMemo(() => parentInvoiceColumns(), []);
  const proofCols = useMemo(() => proofColumns({ withStudent: false }), []);
  const detail = useDialogState<Invoice>();
  const upload = useDialogState<string>();
  // The API takes one proof per invoice at a time: say so before the parent fills the form.
  const pendingProofInvoiceIds = useMemo(
    () => new Set((proofs.data ?? []).filter((proof) => proof.status === "SUBMITTED").map((proof) => proof.invoiceId)),
    [proofs.data],
  );

  // Live QA: cancelled Rs 0.00 invoices cluttered the parent's list.
  const rows = (invoices.data ?? []).filter((invoice) => invoice.status !== "CANCELLED");
  // Unpaid invoices a parent can settle, oldest due date first.
  const payable = rows
    .filter((invoice) => invoice.balanceMinor > 0 && invoice.status !== "CANCELLED" && invoice.status !== "DRAFT")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const onlineGateway = summary.data?.onlineGatewayEnabled ? (summary.data.onlineGateway ?? null) : null;
  return {
    child,
    familyStudentIds,
    summary,
    invoices,
    rows,
    hasOpenInvoice: payable.length > 0,
    payable,
    /** The branch's wallet (JAZZCASH, EASYPAISA, MANUAL), or null when online payment is off. */
    onlineGateway,
    invoiceColumns,
    proofs,
    proofCols,
    // null: the API keeps the proof list to staff, so the section is hidden.
    showProofs: proofs.data !== null && !proofs.isLoading,
    /** Invoices with a proof still awaiting the school's review (a second one is refused). */
    pendingProofInvoiceIds,
    detail,
    upload,
  };
}
