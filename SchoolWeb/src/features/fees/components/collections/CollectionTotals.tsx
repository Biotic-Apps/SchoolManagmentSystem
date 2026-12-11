"use client";

import { MoneyText } from "@/components/shared/MoneyText";
import { StatCard } from "@/components/shared/StatCard";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_OPTIONS } from "../../payment-options";
import type { DailyCollection } from "../../types";

interface CollectionTotalsProps {
  day: DailyCollection | undefined;
  loading: boolean;
}

/**
 * Day total plus one card per payment method (methods with nothing collected show zero).
 * At most three columns: five tiles in one row left too little width at 1440 px and the
 * total wrapped mid-number ("Rs 11,466.4" / "4"). On wide screens the total is a tall
 * tile beside a 2 × 2 grid of methods.
 */
export function CollectionTotals({ day, loading }: CollectionTotalsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard
        label="Total collected"
        className="sm:col-span-2 lg:col-span-1 lg:row-span-2"
        loading={loading}
        value={<MoneyText amountMinor={day ? (day.netMinor ?? day.totalMinor) : undefined} />}
        hint={
          day?.refundedMinor
            ? `${formatMoney(day.totalMinor)} received − ${formatMoney(day.refundedMinor)} refunded`
            : undefined
        }
      />
      {PAYMENT_METHOD_OPTIONS.map((method) => {
        const row = day?.byMethod?.find((item) => item.method === method.id);
        return (
          <StatCard
            key={method.id}
            label={method.name}
            loading={loading}
            value={<MoneyText amountMinor={day ? (row?.amountMinor ?? 0) : undefined} />}
            hint={row?.count !== undefined ? `${row.count} ${row.count === 1 ? "payment" : "payments"}` : undefined}
          />
        );
      })}
    </div>
  );
}
