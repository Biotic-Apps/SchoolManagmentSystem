import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import { EMPTY_VALUE } from "@/lib/format";

interface CollectionRateCardProps {
  percent: number | null;
  loading?: boolean;
}

const BAR_TONE = { success: "bg-success", warning: "bg-warning", error: "bg-error" } as const;

function toneFor(percent: number): keyof typeof BAR_TONE {
  if (percent >= 80) return "success";
  if (percent >= 50) return "warning";
  return "error";
}

/** KPI card in the stat-card layout: collected against billed, with a thin bar coloured by how healthy the rate is. */
export function CollectionRateCard({ percent, loading }: CollectionRateCardProps) {
  const shown = percent === null ? EMPTY_VALUE : `${Math.round(percent)}%`;
  const width = percent === null ? 0 : Math.min(100, Math.max(0, Math.round(percent)));
  return (
    <Card data-stat-card="" className="flex h-full flex-col gap-2 p-4 sm:gap-3 sm:p-5">
      <span className="pt-0.5 text-caption font-medium text-fg-muted">Collection rate</span>
      <div className="mt-auto flex flex-col gap-2">
        {loading ? (
          <Skeleton className="h-8 w-20 sm:h-9" />
        ) : (
          <span className="text-[22px] font-semibold leading-8 tracking-[-0.01em] text-fg tabular-nums sm:text-[28px] sm:leading-9">
            {shown}
          </span>
        )}
        {!loading && percent !== null && (
          <div
            role="progressbar"
            aria-label="Collection rate"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={width}
            aria-valuetext={shown}
            className="h-1.5 overflow-hidden rounded-full bg-surface-sunken"
          >
            <div
              className={cn("h-full rounded-full transition-[width] duration-(--dur-slow) ease-standard", BAR_TONE[toneFor(percent)])}
              style={{ width: `${width}%` }}
            />
          </div>
        )}
        <span className="text-micro text-fg-muted sm:text-caption">
          {percent !== null && percent > 100
            ? "More collected than billed (arrears or advance payments)"
            : "Collected against billed this month"}
        </span>
      </div>
    </Card>
  );
}
