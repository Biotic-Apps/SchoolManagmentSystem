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
  return <thead className={cn("border-b border-border bg-surface-muted", className)} {...props} />;
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("border-b border-border transition-colors duration-(--dur-quick) ease-standard hover:bg-surface-muted", className)} {...props} />;
}

// 40px neutral header, sentence-case 12px medium in the secondary text colour (6.9:1 on --surface-muted).
export function TableHead({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn("h-10 whitespace-nowrap px-4 text-left align-middle text-micro font-medium text-fg-muted", className)}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("h-12 px-4 py-2.5 align-middle text-fg", className)} {...props} />;
}
