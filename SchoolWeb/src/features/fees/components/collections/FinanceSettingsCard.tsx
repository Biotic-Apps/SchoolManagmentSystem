"use client";

import { useState } from "react";
import { Settings2 } from "lucide-react";
import { z } from "zod";
import { DetailList } from "@/components/shared/DetailList";
import { FormDialog } from "@/components/shared/FormDialog";
import { MoneyText } from "@/components/shared/MoneyText";
import { CheckboxField } from "@/components/shared/form/CheckboxField";
import { MoneyField } from "@/components/shared/form/MoneyField";
import { TextField } from "@/components/shared/form/TextField";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useSession } from "@/features/auth/session-context";
import { useCan } from "@/features/auth/use-can";
import { addDays, todayIso } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { moneyText, toMinor, toMoneyText } from "@/lib/money";
import { useServerForm } from "@/lib/use-server-form";
import { optionalIsoDate } from "@/lib/validation";
import { useFinanceSettings, useUpdateFinanceSettings, type FinanceSettings } from "../../finance-settings-api";

const schema = z
  .object({
    booksClosedUntil: optionalIsoDate,
    reopen: z.boolean(),
    maxAdvance: moneyText("the advance limit", { allowZero: true }),
  })
  .superRefine((values, ctx) => {
    if (!values.reopen && values.booksClosedUntil && values.booksClosedUntil >= todayIso()) {
      ctx.addIssue({ code: "custom", path: ["booksClosedUntil"], message: "Books can only be closed up to yesterday" });
    }
  });
type Values = z.infer<typeof schema>;

const defaults = (settings?: FinanceSettings | null): Values => ({
  booksClosedUntil: settings?.booksClosedUntil ?? "",
  reopen: false,
  maxAdvance: toMoneyText(settings?.maxAdvanceMinor ?? 0),
});

/** Branch books lock (audit F-12) and counter advance limit (F-05); principals edit, others read. */
export function FinanceSettingsCard({ branchId }: { branchId: string | null }) {
  const can = useCan();
  const query = useFinanceSettings(branchId);
  const [editing, setEditing] = useState(false);
  if (!branchId) return null;
  const settings = query.data;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>Books and advance limit</CardTitle>
          <CardDescription>
            Nothing dated on or before the closed date can be recorded, changed or reversed. Corrections are recorded today.
          </CardDescription>
        </div>
        {can("fees.approve") && settings && (
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            <Settings2 />
            Change
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : (
          <DetailList
            items={[
              {
                label: "Books closed up to",
                value: settings?.booksClosedUntil ? formatDate(settings.booksClosedUntil) : "Open (no closed period)",
              },
              {
                label: "Advance without confirmation",
                value: <MoneyText amountMinor={settings?.maxAdvanceMinor ?? 0} />,
              },
            ]}
          />
        )}
      </CardContent>
      {editing && settings && (
        <FinanceSettingsDialog branchId={branchId} settings={settings} onClose={() => setEditing(false)} />
      )}
    </Card>
  );
}

function FinanceSettingsDialog({
  branchId,
  settings,
  onClose,
}: {
  branchId: string;
  settings: FinanceSettings;
  onClose: () => void;
}) {
  const update = useUpdateFinanceSettings();
  // Reopening the books and changing the advance limit are principal decisions (API rule).
  const role = useSession().session?.activeRole;
  const principal = role === "PRINCIPAL" || role === "SUPER_ADMIN";
  const { form, submit, submitting, formError } = useServerForm<Values>({
    schema,
    defaultValues: defaults(settings),
    onSubmit: (values) =>
      update.mutateAsync({
        branchId,
        booksClosedUntil: values.reopen ? null : values.booksClosedUntil || null,
        maxAdvanceMinor: toMinor(values.maxAdvance) ?? 0,
      }),
    onSuccess: onClose,
  });

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Books and advance limit"
      description="Closing the books protects reported months. Reopening an earlier period is recorded in the audit log."
      submitLabel="Save"
      submitting={submitting}
      onSubmit={submit}
      form={form}
      error={formError}
    >
      <TextField
        name="booksClosedUntil"
        label="Books closed up to"
        type="date"
        min={principal ? undefined : (settings.booksClosedUntil ?? undefined)}
        max={addDays(todayIso(), -1)}
        hint={
          principal
            ? "Usually the last day of the month you have reported."
            : "You can close further; only the principal can reopen an earlier period."
        }
      />
      {principal && settings.booksClosedUntil && (
        <CheckboxField name="reopen" label="Reopen all periods (clear the closed date)" />
      )}
      <MoneyField
        name="maxAdvance"
        label="Advance credit without confirmation"
        disabled={!principal}
        hint={
          principal
            ? "A counter payment above the open balance by more than this needs the cashier to confirm it."
            : "Set by the principal."
        }
      />
    </FormDialog>
  );
}
