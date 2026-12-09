"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, Scale } from "lucide-react";
import { ErrorState } from "@/components/shared/ErrorState";
import { FormField } from "@/components/shared/FormField";
import { MoneyText } from "@/components/shared/MoneyText";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { SkeletonCard } from "@/components/shared/SkeletonCard";
import { StatCard } from "@/components/shared/StatCard";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/cn";
import { http } from "@/lib/http";
import { todayIso } from "@/lib/dates";
import { accountKeys } from "../keys";

function firstDayOfMonth(): string {
  const today = todayIso();
  return today.slice(0, 8) + "01";
}

interface ProfitLossLine {
  section: string;
  item: string;
  amountMinor: number;
}

interface ProfitLossData {
  /** CASH: money received and paid out between the dates. */
  basis?: string;
  totalIncomeMinor: number;
  totalExpensesMinor: number;
  netMinor: number;
  lines: ProfitLossLine[];
}

export function ProfitLossTab({ branchId }: { branchId: string }) {
  const [from, setFrom] = useState(firstDayOfMonth);
  const [to, setTo] = useState(todayIso);

  const params = { branchId, from, to };
  const query = useQuery({
    queryKey: accountKeys.profitLoss(params),
    queryFn: async () => (await http.get<ProfitLossData>("/profit-loss", params)).data,
    enabled: !!branchId && !!from && !!to,
  });

  const data = query.data;
  const incomeMinor = data?.totalIncomeMinor ?? 0;
  const expenseMinor = data?.totalExpensesMinor ?? 0;
  const netMinor = data?.netMinor ?? 0;

  const incomeRows = (data?.lines ?? []).filter((r) => r.section === "INCOME");
  const expenseRows = (data?.lines ?? []).filter((r) => r.section === "EXPENSE");

  return (
    <div className="flex flex-col gap-4">
      <SectionHeading
        title="Profit & Loss"
        description="Cash basis: fees received minus refunds, other income, expense payments made, and salaries paid plus deductions withheld (tax, EOBI) — all between the dates."
      />
      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <FormField id="pl-from" label="From">
          <Input id="pl-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="sm:w-44" />
        </FormField>
        <FormField id="pl-to" label="To">
          <Input id="pl-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="sm:w-44" />
        </FormField>
      </div>

      {query.error ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <StatCard label="Total income" icon={ArrowUpRight} tone="success" loading={query.isLoading} value={data && <MoneyText amountMinor={incomeMinor} />} />
            <StatCard label="Total expenses" icon={ArrowDownRight} tone="error" loading={query.isLoading} value={data && <MoneyText amountMinor={expenseMinor} />} />
            <StatCard
              label={netMinor < 0 ? "Net loss" : "Net profit"}
              icon={Scale}
              loading={query.isLoading}
              value={data && <MoneyText amountMinor={netMinor} className={netMinor < 0 ? "text-error" : undefined} />}
            />
          </div>

          {query.isLoading ? (
            <SkeletonCard lines={6} />
          ) : (
            data && (
              <div className="min-w-0 overflow-hidden rounded-card border border-border bg-surface">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[20rem] border-collapse text-body">
                    <thead className="border-b border-border bg-surface-muted">
                      <tr>
                        <th scope="col" className="h-10 px-4 text-left text-micro font-medium text-fg-muted">Item</th>
                        <th scope="col" className="h-10 px-4 text-right text-micro font-medium text-fg-muted">Amount</th>
                      </tr>
                    </thead>
                    <StatementSection title="Income" rows={incomeRows} totalLabel="Total income" totalMinor={incomeMinor} />
                    <StatementSection title="Expenses" rows={expenseRows} totalLabel="Total expenses" totalMinor={expenseMinor} />
                    <tfoot>
                      <tr className="border-t-2 border-border-strong">
                        <th scope="row" className="h-12 px-4 text-left font-semibold text-fg">
                          {netMinor < 0 ? "Net loss" : "Net profit"}
                        </th>
                        <td className={cn("h-12 whitespace-nowrap px-4 text-right font-semibold tabular-nums", netMinor < 0 ? "text-error" : "text-fg")}>
                          <MoneyText amountMinor={netMinor} />
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}

function StatementSection({
  title,
  rows,
  totalLabel,
  totalMinor,
}: {
  title: string;
  rows: ProfitLossLine[];
  totalLabel: string;
  totalMinor: number;
}) {
  return (
    <tbody>
      <tr className="border-b border-border">
        <th scope="colgroup" colSpan={2} className="px-4 pb-2 pt-5 text-left text-micro font-semibold uppercase tracking-wide text-fg-muted">
          {title}
        </th>
      </tr>
      {rows.length === 0 && (
        <tr className="border-b border-border">
          <td colSpan={2} className="h-11 px-4 text-fg-muted">Nothing in this period</td>
        </tr>
      )}
      {rows.map((row, i) => (
        <tr key={`${row.item}-${i}`} className="border-b border-border transition-colors hover:bg-surface-muted">
          <td className="h-11 px-4 pl-6 text-fg">{row.item}</td>
          <td className="h-11 whitespace-nowrap px-4 text-right tabular-nums text-fg">
            <MoneyText amountMinor={row.amountMinor} />
          </td>
        </tr>
      ))}
      <tr className="border-b border-border bg-surface-muted">
        <th scope="row" className="h-11 px-4 text-left font-semibold text-fg">{totalLabel}</th>
        <td className="h-11 whitespace-nowrap px-4 text-right font-semibold tabular-nums text-fg">
          <MoneyText amountMinor={totalMinor} />
        </td>
      </tr>
    </tbody>
  );
}
