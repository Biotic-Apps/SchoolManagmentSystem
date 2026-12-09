"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/cn";

interface NavSearchProps {
  value: string;
  onChange: (value: string) => void;
  /** Called on Enter, e.g. to open the first match. */
  onSubmit: () => void;
}

const noSubscribe = () => () => {};

/** Menu filter at the top of the sidebar; Ctrl/⌘+K focuses it. */
export function NavSearch({ value, onChange, onSubmit }: NavSearchProps) {
  const input = useRef<HTMLInputElement>(null);
  // "Ctrl" on the server and first paint; Apple keyboards show ⌘ after hydration.
  const modifier = useSyncExternalStore(
    noSubscribe,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"),
    () => "Ctrl",
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative mb-2">
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle"
      />
      <input
        ref={input}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") onSubmit();
          if (event.key === "Escape") onChange("");
        }}
        placeholder="Search menu…"
        aria-label="Search menu"
        className={cn(
          "peer h-9 w-full rounded-input border border-border bg-surface-muted pl-9 pr-14 text-base text-fg placeholder:text-fg-subtle sm:text-label",
          "outline-none transition-[border-color,box-shadow,background-color] duration-(--dur-quick) hover:border-border-strong focus:border-primary focus:bg-surface focus:shadow-[0_0_0_3px_var(--focus-ring)] [&::-webkit-search-cancel-button]:hidden",
        )}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-fg-muted hover:text-fg"
        >
          <X className="size-3.5" />
        </button>
      ) : (
        <kbd
          aria-hidden
          className={cn(
            "pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded-[4px]",
            "border border-border bg-surface px-1.5 py-0.5 font-sans text-[11px] font-medium leading-4 text-fg-muted",
            "transition-opacity duration-150 peer-focus:opacity-0",
          )}
        >
          <span>{modifier}</span>
          <span>K</span>
        </kbd>
      )}
    </div>
  );
}
