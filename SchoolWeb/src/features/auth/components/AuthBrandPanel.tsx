import type { CSSProperties } from "react";
import { CalendarCheck, MessageSquare, ShieldCheck, Wallet } from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { BrandLogo } from "@/features/branding/components/BrandLogo";
import { AuthStatCard } from "./AuthStatCard";

const HIGHLIGHTS = [
  { icon: CalendarCheck, title: "Attendance, diary and results", text: "Every class's day in one place." },
  { icon: Wallet, title: "Fees and receipts", text: "Challans, payments and dues, always up to date." },
  { icon: MessageSquare, title: "Parents and teachers in touch", text: "Notices, messages and meetings." },
];

/** Rise-in on page load, staggered by `index` (reduced motion: fade only, via --motion-shift). */
function riseIn(index: number): CSSProperties {
  return { animation: `page-in 480ms var(--motion-ease-decelerate) ${120 + index * 80}ms backwards` };
}

interface AuthBrandPanelProps {
  schoolName: string;
  logoUrl?: string | null;
}

/**
 * Side panel of the sign-in pages (desktop only): a quiet grey column with the school's logo and name, what the
 * app does and a small product preview. The school's colour (set on the page) reaches the logo and the chart only.
 */
export function AuthBrandPanel({ schoolName, logoUrl }: AuthBrandPanelProps) {
  return (
    <aside className="hidden min-h-0 flex-col justify-between gap-8 border-r border-border bg-background px-10 py-8 text-fg lg:flex xl:px-14">
      <div className="flex items-center gap-3" style={riseIn(0)}>
        <BrandLogo logoUrl={logoUrl} size="md" />
        <span className="text-card-title font-semibold text-fg">{schoolName}</span>
      </div>

      <div className="flex max-w-md flex-col gap-8">
        <div className="flex flex-col gap-3" style={riseIn(1)}>
          <h2 className="text-[28px] font-semibold leading-9 tracking-[-0.02em] text-fg">
            Your whole school in one simple app
          </h2>
          <p className="text-body text-fg-muted">
            Staff run the school day, and parents follow their children, from the same account.
          </p>
        </div>
        <ul className="flex flex-col gap-4">
          {HIGHLIGHTS.map(({ icon, title, text }, index) => (
            <li key={title} className="flex items-start gap-3" style={riseIn(index + 2)}>
              <IconTile icon={icon} tone="neutral" size="md" className="bg-surface" />
              <span className="flex flex-col">
                <span className="text-label font-medium text-fg">{title}</span>
                <span className="text-caption text-fg-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        {/* Dropped on short screens so the panel never needs to scroll. */}
        <div className="[@media(max-height:760px)]:hidden" style={riseIn(5)}>
          <AuthStatCard />
        </div>
      </div>

      <p className="flex items-center gap-2 text-caption text-fg-muted" style={riseIn(6)}>
        <ShieldCheck className="size-4 shrink-0" aria-hidden />
        Only accounts registered by your school can sign in.
      </p>
    </aside>
  );
}
