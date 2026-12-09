import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

// Flat, quiet tiles. "primary" (the default) is a soft brand tint; status tones use their soft semantic colour.
const TONES = {
  primary: "bg-primary-50 text-primary ring-primary-100",
  success: "bg-success-soft text-success ring-success-border/60",
  warning: "bg-warning-soft text-warning ring-warning-border/60",
  error: "bg-error-soft text-error ring-error-border/60",
  info: "bg-info-soft text-info ring-info-border/60",
  neutral: "bg-surface-muted text-fg-muted ring-border",
};

const SIZES = { sm: "size-8 rounded-input [&_svg]:size-4", md: "size-9 rounded-card [&_svg]:size-[18px]", lg: "size-10 rounded-card [&_svg]:size-5" };

export type IconTileTone = keyof typeof TONES;

interface IconTileProps {
  icon: LucideIcon;
  tone?: IconTileTone;
  size?: keyof typeof SIZES;
  className?: string;
}

/** Small flat square holding one icon — used by KPI tiles, empty states and list leaders. */
export function IconTile({ icon: Icon, tone = "primary", size = "md", className }: IconTileProps) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center ring-1 ring-inset", TONES[tone], SIZES[size], className)}>
      <Icon />
    </span>
  );
}
