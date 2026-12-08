import { useState } from "react";
import { currentPeriod } from "@/lib/period";
import { useFinanceDashboard } from "./dashboard-api";

/**
 * The API sends collected / billed as a fraction (0.87 = 87%). It can exceed 1
 * when arrears or advances are collected (1.6 = 160%), so it is always scaled.
 */
export function toPercent(rate: number | null | undefined): number | null {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return null;
  return rate * 100;
}

export function useFinanceOverview(branchId: string | null) {
  const [month, setMonth] = useState(currentPeriod);
  const query = useFinanceDashboard(branchId, month);
  return {
    month,
    setMonth,
    maxMonth: currentPeriod(),
    query,
    data: query.data ?? null,
    ratePercent: toPercent(query.data?.collectionRate),
  };
}
