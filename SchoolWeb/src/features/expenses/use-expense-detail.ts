import { useCan, useCurrentUserId } from "@/features/auth/use-can";
import { useDialogState } from "@/lib/use-dialog-state";
import { expenseBalance, expensePaid } from "./amounts";
import {
  useCancelExpense,
  useDeleteExpense,
  useFileUrl,
  useSubmitExpense,
  useVoidExpensePayment,
} from "./expenses-api";
import { EDITABLE_STATUSES, PAYABLE_STATUSES } from "./options";
import type { Expense, ExpensePayment } from "./types";

export function useExpenseDetail(expense: Expense | null, onRemoved: () => void) {
  const can = useCan();
  const id = expense?.id ?? "";
  const submit = useSubmitExpense(id);
  const remove = useDeleteExpense(id);
  const cancel = useCancelExpense(id);
  const payment = useDialogState<true>();
  const editor = useDialogState<true>();
  const deleting = useDialogState<true>();
  const cancelling = useDialogState<true>();
  const voiding = useDialogState<ExpensePayment>();
  const voidPayment = useVoidExpensePayment(id);
  const userId = useCurrentUserId();
  const inlineUrl = expense?.billFile?.url ?? expense?.billUrl ?? null;
  const fileId = expense?.billFileId ?? expense?.billFile?.id ?? null;
  const fileUrl = useFileUrl(fileId, !!expense && !inlineUrl);
  const balance = expense ? expenseBalance(expense) : 0;
  const editable = !!expense && EDITABLE_STATUSES.has(expense.status);

  return {
    balance,
    billUrl: inlineUrl ?? fileUrl.data ?? null,
    hasBill: !!(inlineUrl || fileId),
    rights: {
      submit: !!expense && expense.status === "DRAFT" && can("expenses.add"),
      pay: !!expense && PAYABLE_STATUSES.has(expense.status) && balance > 0 && can("expenses.edit"),
      edit: editable && (can("expenses.add") || can("expenses.edit")),
      // Purchase-order bills stay; the API refuses them (409).
      delete: editable && !expense?.purchaseOrderId && can("expenses.delete"),
      // Paid money is never voided: only an approved bill with nothing paid.
      cancel: !!expense && expense.status === "APPROVED" && expensePaid(expense) === 0 && can("expenses.approve"),
    },
    /** Never-submitted drafts are removed; ones with approval history are kept as cancelled. */
    deleteRemovesRow: !expense?.approvalId,
    submitting: submit.isPending,
    submitForApproval: () => submit.mutate(),
    payment,
    editor,
    deleting,
    cancelling,
    remove: {
      pending: remove.isPending,
      error: remove.error,
      run: () =>
        remove.mutate(undefined, {
          onSuccess: (result) => {
            deleting.close();
            if (!result) onRemoved();
          },
        }),
    },
    voiding,
    /** Approvers void a wrong payment; never the person who recorded it (the API also refuses). */
    canVoid: (payment: ExpensePayment) =>
      !payment.voidedAt && can("expenses.approve") && (payment.paidById ?? payment.paidBy?.id) !== userId,
    voidPayment: {
      pending: voidPayment.isPending,
      error: voidPayment.error,
      run: (reason: string) =>
        voiding.item &&
        voidPayment.mutate({ paymentId: voiding.item.id, reason }, { onSuccess: voiding.close }),
    },
    cancel: {
      pending: cancel.isPending,
      error: cancel.error,
      run: (reason: string) => cancel.mutate(reason, { onSuccess: cancelling.close }),
    },
  };
}

export type ExpenseDetail = ReturnType<typeof useExpenseDetail>;
