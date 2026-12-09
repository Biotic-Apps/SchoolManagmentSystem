import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/cn";

interface AppLogoProps {
  className?: string;
  showName?: boolean;
  subtitle?: string;
}

export function AppLogo({ className, showName = true, subtitle }: AppLogoProps) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="grid size-8 shrink-0 place-items-center rounded-card bg-primary text-on-primary">
        <GraduationCap className="size-[18px]" />
      </span>
      {showName && (
        <span className="flex flex-col leading-tight">
          <span className="text-label font-semibold text-fg">eSchool</span>
          {subtitle && <span className="text-micro text-fg-muted">{subtitle}</span>}
        </span>
      )}
    </div>
  );
}
