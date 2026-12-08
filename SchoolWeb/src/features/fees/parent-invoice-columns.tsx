import type { DataTableColumn } from "@/components/shared/DataTable";
import { MoneyText } from "@/components/shared/MoneyText";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate } from "@/lib/format";
import { formatPeriod } from "@/lib/period";
import { NUMERIC_COLUMN } from "@/lib/table";
import type { Invoice } from "./types";

/** Columns hidden on phones; the invoice cell shows the month there instead. */
const WIDE_ONLY = "hidden sm:table-cell";

export function parentInvoiceColumns(): DataTableColumn<Invoice>[] {
  const money = (id: string, header: string, pick: (row: Invoice) => number): DataTableColumn<Invoice> => ({
    id,
    header,
    className: `${NUMERIC_COLUMN} ${WIDE_ONLY}`,
    cell: (row) => <MoneyText amountMinor={pick(row)} currency={row.currency} />,
  });
  // At 390 px the table keeps Invoice, Balance and Status; tapping a row opens the full invoice.
  return [
    {
      id: "invoice",
      header: "Invoice no.",
      className: "whitespace-nowrap font-medium",
      cell: (row) => (
        <span className="flex flex-col">
          {row.invoiceNo}
          <span className="text-caption font-normal text-fg-muted sm:hidden">
            {formatPeriod(row.period)}
          </span>
        </span>
      ),
    },
    { id: "period", header: "Month", className: `whitespace-nowrap ${WIDE_ONLY}`, cell: (row) => formatPeriod(row.period) },
    { id: "due", header: "Due date", className: `whitespace-nowrap ${WIDE_ONLY}`, cell: (row) => formatDate(row.dueDate) },
    money("total", "Total", (row) => row.totalMinor),
    money("paid", "Paid", (row) => row.paidMinor),
    {
      id: "balance",
      header: "Balance",
      className: `${NUMERIC_COLUMN} font-semibold`,
      cell: (row) => <MoneyText amountMinor={row.balanceMinor} currency={row.currency} />,
    },
    { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
  ];
}
