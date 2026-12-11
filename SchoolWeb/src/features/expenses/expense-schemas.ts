import { z } from "zod";
import { todayIso } from "@/lib/dates";
import { moneyText, toMinor, toMoneyText } from "@/lib/money";
import { blankToUndefined, isoDate, optionalIsoDate, optionalText, requiredText } from "@/lib/validation";
import { isRecurring, recurringUntil } from "./amounts";
import type { Expense, ExpenseInput, ExpensePaymentInput, ExpensePaymentMethod, ExpenseUpdateInput } from "./types";

export const expenseSchema = z
  .object({
    categoryId: z.string().min(1, "Choose a category"),
    vendorId: z.string(),
    title: requiredText("a title", 150),
    amount: moneyText("the amount"),
    billDate: isoDate.refine((value) => value <= todayIso(), { message: "The bill date can't be in the future" }),
    dueDate: optionalIsoDate,
    billFileId: z.string(),
    recurringMonthly: z.boolean(),
    untilMonth: z.string(),
    notes: optionalText(1000),
  })
  .refine((values) => !values.dueDate || values.dueDate >= values.billDate, {
    path: ["dueDate"],
    message: "Due date can't be before the bill date",
  });
export type ExpenseFormValues = z.infer<typeof expenseSchema>;

export const expenseDefaults = (): ExpenseFormValues => ({
  categoryId: "",
  vendorId: "",
  title: "",
  amount: "",
  billDate: todayIso(),
  dueDate: "",
  billFileId: "",
  recurringMonthly: false,
  untilMonth: "",
  notes: "",
});

export function toExpenseInput(branchId: string, values: ExpenseFormValues): ExpenseInput {
  const untilMonth = blankToUndefined(values.untilMonth);
  return {
    branchId,
    categoryId: values.categoryId,
    vendorId: blankToUndefined(values.vendorId),
    title: values.title.trim(),
    amountMinor: toMinor(values.amount) ?? 0,
    billDate: values.billDate,
    dueDate: blankToUndefined(values.dueDate),
    billFileId: blankToUndefined(values.billFileId),
    recurring: values.recurringMonthly ? { monthly: true, ...(untilMonth ? { untilMonth } : {}) } : undefined,
    notes: blankToUndefined(values.notes),
  };
}

/** Edit form values of an existing (DRAFT/REJECTED) expense. */
export function expenseValues(expense: Expense): ExpenseFormValues {
  return {
    categoryId: expense.category?.id ?? expense.categoryId ?? "",
    vendorId: expense.vendor?.id ?? expense.vendorId ?? "",
    title: expense.title,
    amount: toMoneyText(expense.amountMinor),
    billDate: expense.billDate,
    dueDate: expense.dueDate ?? "",
    billFileId: expense.billFileId ?? "",
    recurringMonthly: isRecurring(expense),
    untilMonth: recurringUntil(expense) ?? "",
    notes: expense.notes ?? "",
  };
}

export function toExpenseUpdate(values: ExpenseFormValues): ExpenseUpdateInput {
  const input = toExpenseInput("", values);
  return {
    categoryId: input.categoryId,
    title: input.title,
    amountMinor: input.amountMinor,
    billDate: input.billDate,
    vendorId: input.vendorId ?? null,
    dueDate: input.dueDate ?? null,
    billFileId: input.billFileId ?? null,
    recurring: input.recurring ?? null,
    notes: values.notes?.trim() ?? "",
  };
}

export const paymentSchema = (balanceMinor: number) =>
  z.object({
    amount: moneyText("the amount").refine((value) => (toMinor(value) ?? 0) <= balanceMinor, {
      message: "Amount can't be more than the balance",
    }),
    method: z.string().min(1, "Choose a method"),
    reference: optionalText(100),
    paidOn: isoDate.refine((value) => value <= todayIso(), { message: "The payment date can't be in the future" }),
  });
export type PaymentFormValues = z.infer<ReturnType<typeof paymentSchema>>;

export const paymentDefaults = (balanceMinor: number): PaymentFormValues => ({
  amount: toMoneyText(balanceMinor),
  method: "BANK",
  reference: "",
  paidOn: todayIso(),
});

export function toPaymentInput(values: PaymentFormValues, clientRequestId?: string): ExpensePaymentInput {
  return {
    amountMinor: toMinor(values.amount) ?? 0,
    method: values.method as ExpensePaymentMethod,
    reference: blankToUndefined(values.reference),
    paidOn: values.paidOn,
    clientRequestId,
  };
}
