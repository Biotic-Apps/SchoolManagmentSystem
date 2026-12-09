"use client";

import { roleLabel } from "@/config/roles";
import type { NavItem } from "@/config/navigation";
import { AppLogo } from "@/components/shared/AppLogo";
import { useSession } from "@/features/auth/session-context";
import { initials } from "@/lib/format";
import { cn } from "@/lib/cn";
import { SidebarNav } from "./SidebarNav";

interface SidebarProps {
  items: NavItem[];
  activeId: string | null;
}

export function Sidebar({ items, activeId }: SidebarProps) {
  const { session } = useSession();

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh w-62 shrink-0 flex-col border-r border-border bg-surface lg:flex",
        "transition-[width] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)]",
      )}
    >
      {/* Logo header */}
      <div className="flex h-15 shrink-0 items-center justify-between border-b border-border px-4">
        <AppLogo subtitle="School Management" />
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 pb-4 pt-2 [scrollbar-width:thin]">
        <SidebarNav items={items} activeId={activeId} />
      </div>

      {/* Signed-in user, pinned to the bottom */}
      {session && (
        <div className="flex shrink-0 items-center gap-3 border-t border-border px-4 py-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-100 text-micro font-semibold text-on-selected">
            {initials(session.user.name)}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-label font-medium text-fg">{session.user.name}</span>
            <span className="truncate text-caption text-fg-muted">
              {session.assignments.find((item) => item.role === session.activeRole)?.roleName ||
                roleLabel(session.activeRole ?? "")}
            </span>
          </span>
        </div>
      )}
    </aside>
  );
}
