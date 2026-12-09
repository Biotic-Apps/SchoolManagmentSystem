import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface TableProps extends HTMLAttributes<HTMLTableElement> {
  /** Extra classes for the scroll box, e.g. a max height for a sticky header. */
  wrapperClassName?: string;
}

/**
 * The scroll box is `relative` so absolutely positioned content (e.g. `sr-only` header labels)
 * is laid out inside it; otherwise it widens the page on phones.
 */
export function Table({ className, wrapperClassName, ...props }: TableProps) {
  return (
    <div className={cn("relative w-full overflow-x-auto", wrapperClassName)}>
      <table className={cn("w-full caption-bottom border-collapse text-label", className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("border-b border-border bg-gradient-to-b from-[#F8F6FF] to-[#F3F0FF]", className)} {...props} />;
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("border-b border-border/60 transition-colors duration-(--dur-quick) ease-standard hover:bg-selected/50", className)} {...props} />;
}

// Header text was 60 %-alpha primary on the lavender gradient (~2.5:1); --on-selected is 7.7:1 (audit W11).
export function TableHead({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn("h-11 whitespace-nowrap px-5 text-left align-middle text-[11.5px] font-semibold uppercase tracking-[0.06em] text-on-selected", className)}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-5 py-4 align-middle text-fg", className)} {...props} />;
}
