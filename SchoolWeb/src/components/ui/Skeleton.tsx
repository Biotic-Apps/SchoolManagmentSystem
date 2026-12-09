import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Neutral placeholder block with a subtle left-to-right shimmer (a still tint under reduced motion). */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn(
        "rounded-md bg-[linear-gradient(90deg,var(--surface-sunken)_0%,var(--surface-sunken)_35%,var(--surface-muted)_50%,var(--surface-sunken)_65%,var(--surface-sunken)_100%)] bg-[length:200%_100%] animate-shimmer motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}
