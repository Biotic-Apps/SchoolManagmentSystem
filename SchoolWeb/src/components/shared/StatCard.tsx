import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import { EMPTY_VALUE } from "@/lib/format";
import { AnimatedNumber } from "./AnimatedNumber";
import { IconTile, type IconTileTone } from "./IconTile";

interface StatCardProps {
  label: string;
  value?: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: IconTileTone;
  loading?: boolean;
  /** Hover lift — only for tiles wrapped in a link/button. */
  interactive?: boolean;
  className?: string;
}

/**
 * KPI tile: white card, small muted label with an optional quiet icon on the right, a large tabular value
 * (eases only when it changes), and an optional context line. Compact on phones so two fit side by side.
 * Icons are neutral grey; a status `tone` (success, warning, error, info) tints the icon square softly.
 */
export function StatCard({ label, value, hint, icon, tone = "primary", loading, interactive, className }: StatCardProps) {
  const iconTone: IconTileTone = tone === "primary" ? "neutral" : tone;
  return (
    <Card data-stat-card="" interactive={interactive} className={cn("flex h-full flex-col gap-2 p-4 sm:gap-3 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 pt-0.5 text-caption font-medium text-fg-muted">{label}</span>
        {icon && <IconTile icon={icon} tone={iconTone} size="sm" className="hidden min-[400px]:grid" />}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        {loading ? (
          <Skeleton className="h-8 w-20 sm:h-9" />
        ) : (
          <span className="break-words text-[clamp(17px,4.8vw,22px)] font-semibold leading-8 tracking-[-0.01em] text-fg tabular-nums sm:text-[28px] sm:leading-9">
            {value === undefined || value === null ? EMPTY_VALUE : <AnimatedNumber value={value} />}
          </span>
        )}
        {hint && <span className="text-micro text-fg-muted sm:text-caption">{hint}</span>}
      </div>
    </Card>
  );
}
