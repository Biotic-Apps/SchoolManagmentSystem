"use client";

import type { LucideIcon } from "lucide-react";
import { Children, isValidElement, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Fragment } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { useMediaQuery } from "@/lib/use-media-query";

interface PageHeaderProps {
  title: string;
  description?: string;
  /** Kept for compatibility; the header no longer draws an icon tile beside the title. */
  icon?: LucideIcon;
  actions?: ReactNode;
  className?: string;
}

/** Flattens fragments so `<>{a}{b}</>` counts as two actions. */
function flatten(node: ReactNode): ReactNode[] {
  return Children.toArray(node).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment ? flatten(child.props.children) : [child],
  );
}

/**
 * Title + one-line description on the left, actions on the right (primary last).
 * Phones: the last action (the primary) spans the width and any others move into a "More actions" menu.
 * Every action stays mounted in both layouts' lifetime, so actions that own a dialog keep working from the menu.
 */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  const wide = useMediaQuery("(min-width: 640px)");
  const items = flatten(actions);
  return (
    <header className={cn("flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-[20px] font-semibold leading-7 tracking-[-0.01em] text-fg sm:text-page-title">{title}</h1>
        {description && <p className="max-w-3xl text-label text-fg-muted">{description}</p>}
      </div>
      {items.length > 0 &&
        (wide || items.length === 1 ? (
          <div className={cn("flex flex-wrap items-center gap-2", !wide && "[&>*]:w-full")}>{actions}</div>
        ) : (
          <MobileActions primary={items[items.length - 1]} more={items.slice(0, -1)} />
        ))}
    </header>
  );
}

function MobileActions({ primary, more }: { primary: ReactNode; more: ReactNode[] }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative flex items-center gap-2">
      <div className="grid min-w-0 flex-1 gap-2 [&>*]:w-full">{primary}</div>
      <Button
        variant="secondary"
        size="icon"
        aria-label="More actions"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreHorizontal />
      </Button>
      {/* Kept mounted while closed so an action that owns a dialog is not unmounted when the menu closes. */}
      <div
        id={menuId}
        hidden={!open}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button, a")) setOpen(false);
        }}
        className={cn(
          "absolute right-0 top-full z-30 mt-1.5 flex min-w-56 flex-col gap-0.5 rounded-card border border-border bg-surface p-1 shadow-md animate-pop-in",
          "[&>*]:w-full [&>*]:justify-start [&>*]:border-transparent [&>*]:bg-transparent [&>*]:shadow-none [&>*:hover]:bg-surface-sunken",
        )}
      >
        {more}
      </div>
    </div>
  );
}
