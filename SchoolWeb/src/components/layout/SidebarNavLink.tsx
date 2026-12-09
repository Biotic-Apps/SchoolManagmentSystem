import Link from "next/link";
import type { NavItem } from "@/config/navigation";
import { focusRing } from "@/components/ui/styles";
import { cn } from "@/lib/cn";

interface SidebarNavLinkProps {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
}

/** One menu entry: the current section gets a light brand tint, brand text and a brand icon. */
export function SidebarNavLink({ item: { route, label, icon: Icon }, active, onNavigate }: SidebarNavLinkProps) {
  return (
    <Link
      href={route}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/nav relative flex min-h-9 items-center gap-3 rounded-card px-3 py-2 text-label font-medium transition-colors duration-(--dur-quick)",
        active ? "bg-primary-100 text-on-selected" : "text-fg hover:bg-surface-sunken",
        focusRing,
      )}
    >
      <Icon
        className={cn(
          "size-[18px] shrink-0 transition-colors duration-(--dur-quick)",
          active ? "text-primary" : "text-fg-muted group-hover/nav:text-fg",
        )}
      />
      <span className="leading-snug">{label}</span>
    </Link>
  );
}
