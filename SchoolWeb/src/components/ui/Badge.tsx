import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

const badgeVariants = cva(
  "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-input px-2 text-micro font-medium ring-1 ring-inset",
  {
    variants: {
      tone: {
        neutral: "bg-neutral-soft text-neutral ring-neutral-border",
        primary: "bg-primary-50 text-on-selected ring-primary-200",
        success: "bg-success-soft text-success ring-success-border",
        warning: "bg-warning-soft text-warning ring-warning-border",
        error: "bg-error-soft text-error ring-error-border",
        info: "bg-info-soft text-info ring-info-border",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  /** Leading status dot in the tone colour. */
  dot?: boolean;
}

export function Badge({ className, tone, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />}
      {children}
    </span>
  );
}
