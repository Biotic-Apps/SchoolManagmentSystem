"use client";

import { RotateCw } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { Button } from "@/components/ui/Button";
import { formatNumber } from "@/lib/format";
import { useSystemHealth } from "../../support-api";
import { channelList } from "../../support-format";
import { useSupportNotifications } from "../../use-support-notifications";
import { NotificationFilters } from "./NotificationFilters";

interface FailedNotificationsSectionProps {
  schoolId: string;
  canEdit: boolean;
  /** The caller may read system health (which says which channels only log). */
  showHealth: boolean;
}

export function FailedNotificationsSection({ schoolId, canEdit, showHealth }: FailedNotificationsSectionProps) {
  const section = useSupportNotifications(schoolId, canEdit);
  const { query } = section;
  // Live QA: "every message was delivered" while email/SMS only wrote to the server log.
  const logOnly = useSystemHealth(showHealth).data?.logOnlyChannels ?? [];
  const count = formatNumber(section.total);
  const noun = section.total === 1 ? "notification" : "notifications";

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <SectionHeading
          title="Failed notifications"
          actions={
            section.canResendAll && (
              <Button variant="secondary" size="sm" onClick={() => section.confirmAll.show(true)}>
                <RotateCw />
                Resend all
              </Button>
            )
          }
        />
        <p className="text-caption text-fg-muted">Emails, SMS and push messages that could not be delivered.</p>
      </div>
      {logOnly.length > 0 && (
        <InlineNotice tone="warning">
          {channelList(logOnly)} {logOnly.length === 1 ? "is" : "are"} in log-only mode: messages are written to the
          server log and never reach anyone, so they do not appear here as failed. Configure a provider on the server
          to send them for real.
        </InlineNotice>
      )}
      <NotificationFilters list={section.list} />
      <DataTable
        columns={section.columns}
        rows={section.rows}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        emptyTitle="No failed notifications in this period"
        emptyDescription={
          logOnly.length > 0
            ? `No message failed. ${channelList(logOnly)} messages were only logged, not delivered.`
            : "Every message in the selected range was delivered."
        }
        pagination={section.pagination}
      />
      <ConfirmDialog
        open={section.confirmAll.open}
        onOpenChange={section.confirmAll.onOpenChange}
        title="Resend failed notifications?"
        description={`${count} failed ${noun} matching the current filters will be queued to send again.`}
        confirmLabel={`Resend ${count}`}
        loading={section.resendingAll}
        onConfirm={section.confirmResendAll}
      />
    </section>
  );
}
