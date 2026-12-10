import { Ban } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { MoneyText } from "@/components/shared/MoneyText";
import { Button } from "@/components/ui/Button";
import { formatDate, textOrDash } from "@/lib/format";
import { NUMERIC_COLUMN } from "@/lib/table";
import { minor } from "../amounts";
import { methodLabel } from "../options";
import type { ExpensePayment } from "../types";

const voided = (row: ExpensePayment) => (row.voidedAt ? "text-fg-muted line-through" : undefined);

const COLUMNS: DataTableColumn<ExpensePayment>[] = [
  {
    id: "paidOn",
    header: "Paid on",
    className: "whitespace-nowrap",
    cell: (row) => <span className={voided(row)}>{formatDate(row.paidOn)}</span>,
  },
  {
    id: "method",
    header: "Method",
    className: "whitespace-nowrap",
    cell: (row) => <span className={voided(row)}>{methodLabel(row.method)}</span>,
  },
  {
    id: "reference",
    header: "Reference",
    cell: (row) => (
      <div className="flex flex-col">
        <span className={voided(row)}>{textOrDash(row.reference)}</span>
        {row.voidedAt && (
          <span className="text-caption text-fg-muted">Voided{row.voidReason ? `: ${row.voidReason}` : ""}</span>
        )}
      </div>
    ),
  },
  {
    id: "amount",
    header: "Amount",
    className: NUMERIC_COLUMN,
    cell: (row) => <MoneyText amountMinor={minor(row.amountMinor)} className={voided(row)} />,
  },
];

interface ExpensePaymentsProps {
  payments: ExpensePayment[];
  /** Approvers can void a wrong payment (not one they recorded). */
  canVoid?: (payment: ExpensePayment) => boolean;
  onVoid?: (payment: ExpensePayment) => void;
  /** Approved (or part paid): payments can be recorded now, so the empty state says so. */
  payable?: boolean;
}

export function ExpensePayments({ payments, canVoid, onVoid, payable }: ExpensePaymentsProps) {
  const columns: DataTableColumn<ExpensePayment>[] =
    canVoid && onVoid && payments.some(canVoid)
      ? [
          ...COLUMNS,
          {
            id: "actions",
            header: "",
            className: "w-0 whitespace-nowrap text-right",
            cell: (row) =>
              canVoid(row) ? (
                <Button size="sm" variant="ghost" onClick={() => onVoid(row)}>
                  <Ban />
                  Void
                </Button>
              ) : null,
          },
        ]
      : COLUMNS;
  return (
    <DataTable
      columns={columns}
      rows={payments}
      getRowId={(row) => row.id}
      emptyTitle="No payments yet"
      emptyDescription={payable ? "Use Record payment to add the first payment." : "Payments can be recorded once the expense is approved."}
    />
  );
}
