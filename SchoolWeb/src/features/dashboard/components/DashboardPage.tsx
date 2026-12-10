"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { NoticesFeedCard } from "@/features/notices/components/NoticesFeedCard";
import { SetupChecklistCard } from "@/features/school-setup/components/SetupChecklistCard";
import { useDashboard } from "../use-dashboard";
import { useTodayGreeting } from "../use-today-greeting";
import { AttendanceTodayCard } from "./AttendanceTodayCard";
import { ParentHomePanel } from "./parent/ParentHomePanel";
import { DashboardScopeBar } from "./DashboardScopeBar";
import { FinanceTodayCard } from "./FinanceTodayCard";
import { PendingPanel } from "./PendingPanel";
import { SummaryStats } from "./SummaryStats";
import { TeacherTodayPanel } from "./TeacherTodayPanel";

/** "Branch name" when the dashboard covers one branch, "All branches" when it spans several. */
function scopeLabel(dashboard: ReturnType<typeof useDashboard>): string | null {
  const { scope } = dashboard;
  const branches = scope.branches;
  if (scope.scope.branchId) return branches.find((branch) => branch.id === scope.scope.branchId)?.name ?? null;
  if (branches.length === 1) return branches[0].name;
  if (branches.length > 1) return "All branches";
  return null;
}

export function DashboardPage() {
  const dashboard = useDashboard();
  const { date, greeting } = useTodayGreeting();
  const isParent = dashboard.view === "parent";
  const firstName = dashboard.greetingName.split(" ")[0] || dashboard.greetingName;
  // Fees are per branch: the chosen branch, or the only one the role has.
  const { scope } = dashboard;
  const financeBranch = scope.scope.branchId ?? (scope.branches.length === 1 ? scope.branches[0].id : null);
  const description = [date, isParent ? null : scopeLabel(dashboard)].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader
        title={firstName ? `${greeting}, ${firstName}` : dashboard.title}
        description={description || undefined}
        actions={isParent || !dashboard.scope.showPicker ? undefined : <DashboardScopeBar scope={dashboard.scope} />}
      />

      {isParent ? (
        <ParentHomePanel />
      ) : (
        <>
          <SetupChecklistCard branchId={dashboard.scope.scope.branchId} />
          {dashboard.showPending && <PendingPanel branchId={dashboard.scope.scope.branchId} />}
          {dashboard.view === "teacher" && <TeacherTodayPanel />}
          {dashboard.attendanceToday && (
            <AttendanceTodayCard counts={dashboard.attendanceToday} linked={dashboard.canOpenAttendance} />
          )}
          {dashboard.showFinance && financeBranch && <FinanceTodayCard branchId={financeBranch} href={dashboard.financeHref} />}
          <SummaryStats dashboard={dashboard} />
        </>
      )}
      {dashboard.showNoticesFeed && <NoticesFeedCard />}
    </>
  );
}
