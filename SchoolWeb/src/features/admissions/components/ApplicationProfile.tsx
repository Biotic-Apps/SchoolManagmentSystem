import { DetailList } from "@/components/shared/DetailList";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { paymentMethodLabel } from "@/features/fees/payment-options";
import { GENDER_OPTIONS, optionName } from "@/features/people/options";
import { formatDate, formatMoney, humanize, textOrDash } from "@/lib/format";
import type { AdmissionFeeRecord, Application } from "../types";

/** "Paid · Rs 2,500 · Cheque · ref QA-1": what the office recorded at confirmation. */
function feeText(fee: AdmissionFeeRecord): string {
  return [
    humanize(fee.status),
    fee.amountMinor != null ? formatMoney(fee.amountMinor) : null,
    fee.method ? paymentMethodLabel(fee.method) : null,
    fee.reference ? `ref ${fee.reference}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Class, child and note details of an application. */
export function ApplicationProfile({ app }: { app: Application }) {
  const { child, medical } = app;
  const items = [
    { label: "Class", value: textOrDash(app.className) },
    { label: "Applied on", value: formatDate(app.createdAt) },
    { label: "Date of birth", value: formatDate(child?.dob) },
    { label: "Gender", value: textOrDash(optionName(GENDER_OPTIONS, child?.gender)) },
    { label: "B-Form number", value: textOrDash(child?.bForm) },
    { label: "Previous school", value: textOrDash(child?.previousSchool) },
    { label: "Notes", value: textOrDash(app.notes) },
    ...(app.decisionReason ? [{ label: "Decision reason", value: app.decisionReason }] : []),
    ...(app.admissionFee ? [{ label: "Admission fee (at confirmation)", value: feeText(app.admissionFee) }] : []),
  ];

  return (
    <>
      <section className="flex flex-col gap-3">
        <SectionHeading title="Child" />
        <DetailList items={items} />
      </section>
      <section className="flex flex-col gap-3">
        <SectionHeading title="Medical" />
        <DetailList
          items={[
            { label: "Allergies", value: textOrDash(medical?.allergies) },
            { label: "Medical conditions", value: textOrDash(medical?.conditions) },
            { label: "Notes for staff", value: textOrDash(medical?.notes) },
          ]}
        />
      </section>
    </>
  );
}
