"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/cn";

interface FilterBarProps {
  /**
   * `label` names the box for screen readers; it falls back to the placeholder,
   * which alone is not a label and disappears on typing (audit W10).
   */
  search?: { value: string; onChange: (value: string) => void; placeholder?: string; label?: string };
  onReset?: () => void;
  children?: ReactNode;
}

/** Filters inside a FilterBar report whether they are set, so the phone "Filters" button can show a count. */
const ActiveFilterContext = createContext<((id: string, active: boolean) => void) | null>(null);

/** Call from a filter control rendered inside a FilterBar (FilterSelect does). Harmless anywhere else. */
export function useActiveFilter(active: boolean) {
  const report = useContext(ActiveFilterContext);
  const id = useId();
  useEffect(() => {
    if (!report) return;
    report(id, active);
    return () => report(id, false);
  }, [report, id, active]);
}

/**
 * Search plus filter controls above a list.
 * Desktop: one wrapping row. Phones (below 768px): the search box stays visible and the other filters move into a
 * bottom sheet behind a "Filters" button that shows how many filters are set.
 * The filters are rendered once in both layouts (the sheet is the same element restyled), so their state is kept.
 */
export function FilterBar({ search, onReset, children }: FilterBarProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const panelId = useId();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hasFilters = !!children;
  const activeCount = Object.values(active).filter(Boolean).length;

  const report = useCallback((id: string, isActive: boolean) => {
    setActive((prev) => (!!prev[id] === isActive ? prev : { ...prev, [id]: isActive }));
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("button, input, [tabindex]:not([tabindex='-1'])")?.focus();
    const onKey = (event: KeyboardEvent) => {
      // An open select/menu inside the sheet handles its own Escape first.
      if (event.key !== "Escape" || document.querySelector("[data-radix-popper-content-wrapper]")) return;
      close();
    };
    const desktop = window.matchMedia("(min-width: 768px)");
    const onWide = () => desktop.matches && setOpen(false);
    document.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onWide);
    };
  }, [open, close]);

  return (
    <ActiveFilterContext.Provider value={report}>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        {(search || hasFilters) && (
          <div className={cn("flex items-center gap-2", !search && "md:hidden")}>
            {search && (
              <div className="relative min-w-0 flex-1 md:w-72 md:flex-none">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle"
                />
                <Input
                  type="search"
                  value={search.value}
                  placeholder={search.placeholder ?? "Search"}
                  aria-label={search.label ?? search.placeholder ?? "Search"}
                  onChange={(event) => search.onChange(event.target.value)}
                  className="pl-9"
                />
              </div>
            )}
            {hasFilters && (
              <Button
                ref={triggerRef}
                variant="secondary"
                className="md:hidden"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen(true)}
              >
                <SlidersHorizontal />
                Filters
                {activeCount > 0 && (
                  <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-micro font-semibold tabular-nums text-on-primary">
                    {activeCount}
                    <span className="sr-only"> active</span>
                  </span>
                )}
              </Button>
            )}
          </div>
        )}

        {hasFilters && open && (
          <div aria-hidden className="fixed inset-0 z-40 bg-overlay animate-fade-in md:hidden" onClick={close} />
        )}
        {hasFilters && (
          <div
            ref={panelRef}
            id={panelId}
            role={open ? "dialog" : undefined}
            aria-modal={open || undefined}
            aria-labelledby={open ? titleId : undefined}
            className={cn(
              "md:contents",
              open
                ? "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:flex max-md:max-h-[85dvh] max-md:flex-col max-md:rounded-t-dialog max-md:border max-md:border-b-0 max-md:border-border max-md:bg-surface max-md:shadow-lg max-md:animate-sheet-in-bottom"
                : "max-md:hidden",
            )}
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3 md:hidden">
              <h2 id={titleId} className="text-card-title font-semibold text-fg">
                Filters
              </h2>
              <Button variant="ghost" size="icon" aria-label="Close filters" onClick={close}>
                <X />
              </Button>
            </div>
            <div className="flex flex-col gap-3 overflow-y-auto p-4 md:contents max-md:[&>*]:w-full">{children}</div>
            <div className="flex gap-2 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
              {onReset && (
                <Button variant="secondary" className="flex-1" onClick={onReset}>
                  Reset
                </Button>
              )}
              <Button className="flex-1" onClick={close}>
                Show results
              </Button>
            </div>
          </div>
        )}

        {onReset && (
          <Button variant="ghost" onClick={onReset} className={cn("md:ml-auto", hasFilters && "max-md:hidden")}>
            Reset filters
          </Button>
        )}
      </div>
    </ActiveFilterContext.Provider>
  );
}
