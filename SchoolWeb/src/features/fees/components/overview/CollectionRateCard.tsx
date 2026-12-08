import { ProgressBar } from "@/components/shared/ProgressBar";
import { Card, CardContent } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EMPTY_VALUE } from "@/lib/format";

interface CollectionRateCardProps {
  percent: number | null;
  loading?: boolean;
}

function toneFor(percent: number) {
  if (percent >= 80) return "success" as const;
  if (percent >= 50) return "warning" as const;
  return "error" as const;
}

export function CollectionRateCard({ percent, loading }: CollectionRateCardProps) {
  const shown = percent === null ? EMPTY_VALUE : `${Math.round(percent)}%`;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-label text-fg-muted">Collection rate</span>
          {loading ? (
            <Skeleton className="h-6 w-16" />
          ) : (
            <span className="text-card-title font-semibold tabular-nums text-fg">
              {shown}
            </span>
          )}
        </div>
        {!loading && percent !== null && (
          <ProgressBar percent={percent} valueText={shown} tone={toneFor(percent)} label="Collection rate" />
        )}
        <span className="text-caption text-fg-muted">
          {percent !== null && percent > 100
            ? "More was collected than billed this month (arrears or advance payments)."
            : "Collected against billed for the month."}
        </span>
      </CardContent>
    </Card>
  );
}
