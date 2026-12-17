"use client";

import Link from "next/link";
import { AlarmClock, CalendarCheck, Receipt, Wallet } from "lucide-react";
import { ErrorState } from "@/components/shared/ErrorState";
import { MoneyText } from "@/components/shared/MoneyText";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatCard } from "@/components/shared/StatCard";
import { Card } from "@/components/ui/Card";
import { focusRing } from "@/components/ui/styles";
import { useFinanceOverview } from "@/features/fees/use-finance-overview";
import { cn } from "@/lib/cn";

/** Fees at a glance for roles that hold fees.view (live QA: the accountant saw no figures). */
export function FinanceTodayCard({ branchId, href }: { branchId: string; href: string | undefined }) {
  const { data, query, ratePercent } = useFinanceOverview(branchId);
  const loading = query.isLoading;
  if (query.error) {
    return (
      <Card>
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </Card>
    );
  }
  const stats = [
    { label: "Collected today", icon: CalendarCheck, value: data?.todayCollectedMinor },
    {
      label: "Collected this month",
      icon: Wallet,
      value: data?.collectedMinor,
      // Over 100% means old dues and advances were paid too; "261% of billed" read like an error (live QA).
      hint:
        ratePercent === null
          ? undefined
          : ratePercent > 100
            ? "Includes old dues and advances"
            : `${Math.round(ratePercent)}% of this month's bills`,
    },
    { label: "Outstanding", icon: Receipt, value: data?.outstandingMinor },
    { label: "Overdue", icon: AlarmClock, value: data?.overdueMinor },
  ];
  return (
    <section aria-labelledby="dashboard-fees" className="flex flex-col gap-3">
      <SectionHeading id="dashboard-fees" title="Fees" level={2} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((stat) => {
          const card = (
            <StatCard
              label={stat.label}
              icon={stat.icon}
              hint={stat.hint}
              loading={loading}
              interactive={!!href}
              value={data ? <MoneyText amountMinor={stat.value} /> : undefined}
            />
          );
          return href ? (
            <Link key={stat.label} href={href} className={cn("block h-full rounded-card", focusRing)}>
              {card}
            </Link>
          ) : (
            <div key={stat.label}>{card}</div>
          );
        })}
      </div>
    </section>
  );
}
