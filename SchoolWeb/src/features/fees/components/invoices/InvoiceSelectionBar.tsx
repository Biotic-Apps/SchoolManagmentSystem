"use client";

import { Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { InvoicesTab } from "../../use-invoices-tab";

/** Bulk issue of the DRAFT invoices on the current page. */
export function InvoiceSelectionBar({ tab }: { tab: InvoicesTab }) {
  const { selection } = tab;
  if (selection.draftCount === 0) return null;
  const count = selection.selectedIds.length;

  return (
    <div
      role="region"
      aria-label="Draft invoice selection"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-card border px-3 py-2 sm:px-4",
        count > 0 ? "border-primary-200 bg-primary-50" : "border-border bg-surface-muted",
      )}
    >
      <span className={cn("text-label", count > 0 ? "font-medium text-on-selected" : "text-fg-muted")}>
        {count > 0 ? (
          <>
            <span className="tabular-nums">{count}</span> draft {count === 1 ? "invoice" : "invoices"} selected
          </>
        ) : (
          "Select draft invoices to issue them"
        )}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {count > 0 ? (
          <Button variant="ghost" size="sm" onClick={selection.clear}>
            Clear
          </Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={selection.selectAll}>
            Select all drafts ({selection.draftCount})
          </Button>
        )}
        <Button size="sm" disabled={count === 0} loading={tab.issuing} onClick={tab.issueSelected}>
          <Send />
          Issue selected
        </Button>
      </div>
    </div>
  );
}
