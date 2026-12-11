import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AnimatedNumber } from "@/components/shared/AnimatedNumber";
import { IconTile, type IconTileTone } from "@/components/shared/IconTile";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/cn";

/** Only status tones colour the figure; brand, info and neutral keep it in the text colour. */
const VALUE_TONE: Partial<Record<IconTileTone, string>> = {
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
};

interface KpiTileProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  tone?: IconTileTone;
  /** The tile opens this page (all of it, or the figures when there is a footer action). */
  href?: string | null;
  /** Action under the figures (e.g. download challan). */
  footer?: ReactNode;
}

/** Parent KPI in the stat-card layout: label with a quiet icon, a large figure, a detail line and an optional action. */
export function KpiTile({ label, value, hint, icon, tone = "neutral", href, footer }: KpiTileProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 pt-0.5 text-caption font-medium text-fg-muted">{label}</span>
        <IconTile icon={icon} tone="neutral" size="sm" className="hidden min-[400px]:grid" />
      </div>
      <div className="flex flex-col gap-1">
        <span
          className={cn(
            "text-[22px] font-semibold leading-8 tracking-[-0.01em] tabular-nums sm:text-[28px] sm:leading-9",
            VALUE_TONE[tone] ?? "text-fg",
          )}
        >
          <AnimatedNumber value={value} />
        </span>
        {hint && <span className="text-micro text-fg-muted sm:text-caption">{hint}</span>}
      </div>
    </>
  );
  // With a footer action the link covers only the figures, so the action keeps its own tap target.
  const cover = footer
    ? "rounded-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    : "after:absolute after:inset-0 after:rounded-card focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary";
  return (
    <Card interactive={!!href} className="relative flex h-full flex-col gap-2 p-4 sm:gap-3 sm:p-5">
      {href ? (
        <Link href={href} className={cn("flex flex-1 flex-col justify-between gap-2 outline-none sm:gap-3", cover)}>
          {body}
        </Link>
      ) : (
        body
      )}
      {footer && <div className="mt-auto">{footer}</div>}
    </Card>
  );
}
