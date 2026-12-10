"use client";

import { Ban, Banknote, Pencil, Send, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { MoneyText } from "@/components/shared/MoneyText";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { ReasonDialog } from "@/components/shared/ReasonDialog";
import { Button } from "@/components/ui/Button";
import { errorMessage } from "@/lib/error-messages";
import { minor } from "../amounts";
import type { Expense } from "../types";
import { useExpenseDetail } from "../use-expense-detail";
import type { ExpenseLookups } from "../use-expense-lookups";
import { ExpensePayments } from "./ExpensePayments";
import { ExpenseFormDialog } from "./ExpenseFormDialog";
import { ExpenseSummary } from "./ExpenseSummary";
import { PaymentDialog } from "./PaymentDialog";

interface ExpenseDetailDrawerProps {
  expense: Expense | null;
  lookups: ExpenseLookups;
  onClose: () => void;
}

export function ExpenseDetailDrawer({ expense, lookups, onClose }: ExpenseDetailDrawerProps) {
  const detail = useExpenseDetail(expense, onClose);

  return (
    <DetailDrawer
      open={!!expense}
      onOpenChange={(next) => {
        if (next) return;
        detail.payment.close();
        onClose();
      }}
      title={expense?.title ?? "Expense"}
      description={
        expense && (
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={expense.status} />
            <MoneyText amountMinor={minor(expense.amountMinor)} className="font-medium text-fg" />
          </span>
        )
      }
      actions={
        expense && (
          <>
            {detail.rights.submit && (
              <Button size="sm" loading={detail.submitting} onClick={detail.submitForApproval}>
                <Send />
                Submit for approval
              </Button>
            )}
            {detail.rights.pay && (
              <Button size="sm" onClick={() => detail.payment.show(true)}>
                <Banknote />
                Record payment
              </Button>
            )}
            {detail.rights.edit && (
              <Button size="sm" variant="secondary" onClick={() => detail.editor.show(true)}>
                <Pencil />
                Edit
              </Button>
            )}
            {detail.rights.delete && (
              <Button size="sm" variant="secondary" onClick={() => detail.deleting.show(true)}>
                <Trash2 />
                Delete
              </Button>
            )}
            {detail.rights.cancel && (
              <Button size="sm" variant="secondary" onClick={() => detail.cancelling.show(true)}>
                <Ban />
                Cancel bill
              </Button>
            )}
            {detail.hasBill && <DownloadButton url={detail.billUrl} label="Bill copy" size="sm" />}
          </>
        )
      }
    >
      {expense && (
        <>
          {expense.status === "CANCELLED" && (
            <InlineNotice tone="warning">
              Cancelled{expense.cancelReason ? `: ${expense.cancelReason}` : "."}
            </InlineNotice>
          )}
          <ExpenseSummary expense={expense} lookups={lookups} />
          <section className="flex flex-col gap-3">
            <SectionHeading title="Payments" />
            <ExpensePayments
              payments={expense.payments ?? []}
              canVoid={detail.canVoid}
              onVoid={(payment) => detail.voiding.show(payment)}
              payable={expense.status === "APPROVED" || expense.status === "PARTIALLY_PAID"}
            />
          </section>
          {detail.payment.open && (
            <PaymentDialog expenseId={expense.id} balanceMinor={detail.balance} onClose={detail.payment.close} />
          )}
          {detail.editor.open && (
            <ExpenseFormDialog
              branchId={expense.branchId ?? ""}
              lookups={lookups}
              editing={expense}
              onClose={detail.editor.close}
              onSaved={detail.editor.close}
            />
          )}
          <ConfirmDialog
            open={detail.deleting.open}
            onOpenChange={detail.deleting.onOpenChange}
            title={`Delete ${expense.title}?`}
            description={
              detail.deleteRemovesRow
                ? "This draft has never been sent for approval and is removed for good."
                : "This expense went through approval before, so it is kept as cancelled for the record."
            }
            confirmLabel="Delete"
            tone="danger"
            loading={detail.remove.pending}
            error={detail.remove.error ? errorMessage(detail.remove.error) : null}
            onConfirm={detail.remove.run}
          />
          <ReasonDialog
            open={detail.voiding.open}
            onOpenChange={detail.voiding.onOpenChange}
            title="Void this payment?"
            description="Use this for a wrong or duplicate payment. The payment stays on record as voided, the bill reopens, and the profit and loss takes it out in this month."
            submitLabel="Void payment"
            submitting={detail.voidPayment.pending}
            error={detail.voidPayment.error ? errorMessage(detail.voidPayment.error) : null}
            onSubmit={detail.voidPayment.run}
          />
          <ReasonDialog
            open={detail.cancelling.open}
            onOpenChange={detail.cancelling.onOpenChange}
            title={`Cancel ${expense.title}?`}
            description="The approved bill is voided and can no longer be paid. Nothing has been paid against it."
            submitLabel="Cancel bill"
            submitting={detail.cancel.pending}
            error={detail.cancel.error ? errorMessage(detail.cancel.error) : null}
            onSubmit={detail.cancel.run}
          />
        </>
      )}
    </DetailDrawer>
  );
}
