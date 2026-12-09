import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconTile, type IconTileTone } from "./IconTile";

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  tone?: IconTileTone;
  className?: string;
}

/** Centred empty message: a quiet icon in a neutral circle, a title, one line of help and an optional action. */
export function EmptyState({ title, description, icon: Icon = Inbox, action, tone = "neutral", className }: EmptyStateProps) {
  return (
    <div className={cn("flex animate-fade-in flex-col items-center justify-center gap-3 px-6 py-12 text-center", className)}>
      {tone === "neutral" || tone === "primary" ? (
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-surface-sunken text-fg-muted [&_svg]:size-6">
          <Icon />
        </span>
      ) : (
        <IconTile icon={Icon} tone={tone} size="lg" className="size-14 rounded-full [&_svg]:size-6" />
      )}
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-card-title font-semibold text-fg">{title}</p>
        {description && <p className="text-label text-fg-muted">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
