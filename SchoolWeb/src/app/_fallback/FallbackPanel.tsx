import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { BRAND } from "@/lib/brand";

interface FallbackPanelProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Links/buttons under the text. */
  actions: ReactNode;
  /** Full-page centred card (public pages) instead of a block inside the portal shell. */
  standalone?: boolean;
}

/**
 * Body of the 404 and error screens (audit W1). Server- and client-safe: no hooks, so error.tsx
 * (a Client Component) and not-found.tsx (a Server Component) can both use it.
 */
export function FallbackPanel({ icon: Icon, title, description, actions, standalone }: FallbackPanelProps) {
  const body = (
    <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
      <div className="rounded-2xl bg-primary/5 p-4 text-primary ring-1 ring-primary/10">
        <Icon aria-hidden className="size-7" />
      </div>
      <div className="flex max-w-md flex-col gap-1.5">
        <h1 className="text-xl font-semibold text-fg">{title}</h1>
        <p className="text-label leading-relaxed text-fg-muted">{description}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">{actions}</div>
    </div>
  );
  if (!standalone) return body;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4">
      <p className="mb-2 text-label font-semibold tracking-tight text-primary">{BRAND}</p>
      <section className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-sm">{body}</section>
    </main>
  );
}
