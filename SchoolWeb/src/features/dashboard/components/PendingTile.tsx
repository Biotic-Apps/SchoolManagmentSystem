import Link from "next/link";
import { Skeleton } from "@/components/ui/Skeleton";
import { AnimatedNumber } from "@/components/shared/AnimatedNumber";
import { IconTile } from "@/components/shared/IconTile";
import { cardInteractive, cardSurface, focusRing } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import { EMPTY_VALUE } from "@/lib/format";
import type { PendingDefinition } from "../pending-definitions";

const COUNT_TONE = { warning: "text-warning", error: "text-error" } as const;

interface PendingTileProps {
  tile: PendingDefinition & { count: number | undefined; href: string };
  loading: boolean;
}

/** White stat card linking to the queue: label and a quiet icon on top, the count below (coloured only when non-zero). */
export function PendingTile({ tile, loading }: PendingTileProps) {
  return (
    <Link
      href={tile.href}
      className={cn("flex h-full flex-col gap-2 p-4 sm:gap-3", cardSurface, cardInteractive, focusRing)}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 min-w-0 pt-0.5 text-caption font-medium text-fg-muted">{tile.label}</span>
        <IconTile icon={tile.icon} tone="neutral" size="sm" className="hidden min-[400px]:grid" />
      </span>
      {loading ? (
        <Skeleton className="mt-auto h-7 w-10" />
      ) : (
        <span
          className={cn(
            "mt-auto text-[22px] font-semibold leading-7 tabular-nums sm:text-[24px] sm:leading-8",
            tile.count ? COUNT_TONE[tile.tone] : "text-fg",
          )}
        >
          <AnimatedNumber value={tile.count ?? EMPTY_VALUE} />
        </span>
      )}
    </Link>
  );
}
