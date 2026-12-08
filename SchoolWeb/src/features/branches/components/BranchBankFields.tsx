"use client";

import { useWatch } from "react-hook-form";
import { FormSection } from "@/components/shared/FormSection";
import { TextField } from "@/components/shared/form/TextField";
import { TextareaField } from "@/components/shared/form/TextareaField";
import { SelectField } from "@/components/shared/form/SelectField";
import { useGatewayAvailability } from "../api";
import { ONLINE_GATEWAY_OPTIONS } from "../settings-schema";

/** Wallets without server credentials are marked and can't be newly chosen (the current value stays visible). */
function useGatewayOptions() {
  const availability = useGatewayAvailability().data;
  const current = useWatch({ name: "onlineGateway" }) as string | undefined;
  return ONLINE_GATEWAY_OPTIONS.map((option) => {
    const configured = availability?.find((gateway) => gateway.key === option.id)?.configured;
    if (option.id === "NONE" || configured !== false) return option;
    return { ...option, name: `${option.name} (not set up on this server)`, disabled: option.id !== current };
  });
}

/** Deposit account printed on the bank, school and parent copies of every fee challan. */
export function BranchBankFields() {
  const gatewayOptions = useGatewayOptions();
  return (
    <FormSection
      title="Fee challan bank details"
      description="Printed on every challan. Leave empty if parents pay at the school counter."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="bankName" label="Bank name" placeholder="e.g. HBL, Meezan Bank" maxLength={80} />
        <TextField name="bankBranchCode" label="Bank branch code" placeholder="e.g. 0456" maxLength={20} />
      </div>
      <TextField name="bankAccountTitle" label="Account title" maxLength={100} />
      <TextField
        name="bankAccountNumber"
        label="Account number / IBAN"
        maxLength={34}
        autoComplete="off"
        inputClassName="font-mono"
      />
      <TextareaField
        name="challanNote"
        label="Note on challans"
        hint="Optional, e.g. refund policy. Each challan already prints the fee plan's late fee (Payable after …), so don't repeat late-fee amounts here. Up to 300 characters."
        rows={2}
      />
      <SelectField
        name="onlineGateway"
        label="Online fee payment"
        options={gatewayOptions}
        hint="Parents see Pay Online only when a wallet is chosen. The wallet's merchant account must be set up on the server."
        required
      />
    </FormSection>
  );
}
