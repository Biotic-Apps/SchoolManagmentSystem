import { formatMoney } from "@/lib/format";
import { formatPeriod } from "@/lib/period";
import { structureTotals } from "../normalize";
import type { SalaryStructure } from "../types";
import { AmountList, type AmountRow } from "./AmountList";

const itemRows = (items: SalaryStructure["allowances"]): AmountRow[] =>
  (items ?? []).map((item) => ({ label: item.name, amountMinor: item.amountMinor }));

/** Current structure with gross and net worked out for display (the API calculates payroll). */
export function StructureSummary({ structure }: { structure: SalaryStructure }) {
  const totals = structureTotals(structure);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-label text-fg-muted">Effective from {formatPeriod(structure.effectiveFrom)}</p>
      {totals.net < 0 && (
        <p role="alert" className="rounded-input border border-warning-border bg-warning-soft px-3 py-2 text-label text-fg">
          Deductions ({formatMoney(totals.deductions)}) are more than basic + allowances ({formatMoney(totals.gross)}). Each month only
          the pay can be taken; the remaining {formatMoney(-totals.net)} carries to the next month and keeps growing. Change the salary to
          fix it.
        </p>
      )}
      <AmountList
        title="Earnings"
        rows={[
          { label: "Basic salary", amountMinor: structure.basicMinor },
          ...itemRows(structure.allowances),
          { label: "Gross salary", amountMinor: totals.gross, total: true },
        ]}
      />
      <AmountList
        title="Deductions"
        rows={[...itemRows(structure.deductions), { label: "Total deductions", amountMinor: totals.deductions, total: true }]}
      />
      <AmountList rows={[{ label: "Net salary (before attendance and overtime)", amountMinor: totals.net, total: true }]} />
      <p className="text-label text-fg-muted">
        Overtime:{" "}
        {structure.overtimeRateMinor ? `fixed ${formatMoney(structure.overtimeRateMinor)} an hour` : "paid by the school rule in Pay rules"}
      </p>
    </div>
  );
}
