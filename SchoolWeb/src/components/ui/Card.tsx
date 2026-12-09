import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { cardInteractive, cardSelected, cardSurface } from "./styles";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Hover border + light shadow — only for cards that are (or wrap) a link/button. */
  interactive?: boolean;
  /** Light brand tint with a brand border. */
  selected?: boolean;
}

type DivProps = HTMLAttributes<HTMLDivElement>;

export function Card({ className, interactive, selected, ...props }: CardProps) {
  return (
    <div
      className={cn(cardSurface, "min-w-0", interactive && cardInteractive, selected && cardSelected, className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: DivProps) {
  return <div className={cn("flex flex-col gap-1 px-4 pt-4 sm:px-5 sm:pt-5", className)} {...props} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("text-card-title font-semibold text-fg", className)} {...props} />;
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-caption text-fg-muted", className)} {...props} />;
}

export function CardContent({ className, ...props }: DivProps) {
  return <div className={cn("p-4 sm:p-5", className)} {...props} />;
}
