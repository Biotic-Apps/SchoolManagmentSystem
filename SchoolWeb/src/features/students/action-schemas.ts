import { z } from "zod";
import { toIsoDate } from "@/lib/dates";
import { isoDate, pastIsoDate, requiredText } from "@/lib/validation";
import type { ChangeSectionInput } from "./types";

const reason = requiredText("the reason", 500);

const ROLL_NO = /^\d{1,3}$/;

/** `currentSectionId`: staying in it is allowed only to give a new roll number. */
export const changeSectionSchema = (currentSectionId: string | null) =>
  z
    .object({
      sectionId: z.string().min(1, "Choose a section"),
      // Same rule as the API: registers would lose the student until a future date.
      effectiveDate: pastIsoDate,
      rollNo: z
        .string()
        .trim()
        .refine((value) => !value || (ROLL_NO.test(value) && Number(value) >= 1), {
          message: "Enter a roll number from 1 to 999",
        }),
      reason,
    })
    .refine((values) => values.sectionId !== currentSectionId || !!values.rollNo, {
      path: ["rollNo"],
      message: "Enter the new roll number, or choose another section",
    });
export type ChangeSectionValues = z.infer<ReturnType<typeof changeSectionSchema>>;

export const toChangeSectionInput = (values: ChangeSectionValues): ChangeSectionInput => ({
  sectionId: values.sectionId,
  effectiveDate: values.effectiveDate,
  reason: values.reason.trim(),
  rollNo: values.rollNo ? Number(values.rollNo) : undefined,
});

export const transferSchema = z.object({
  toBranchId: z.string().min(1, "Choose the destination branch"),
  effectiveDate: isoDate,
  reason,
});
export type TransferValues = z.infer<typeof transferSchema>;

export const withdrawSchema = z.object({ effectiveDate: isoDate, reason });
export type WithdrawValues = z.infer<typeof withdrawSchema>;

export const acceptTransferSchema = z.object({ sectionId: z.string().min(1, "Choose a section") });
export type AcceptTransferValues = z.infer<typeof acceptTransferSchema>;

const today = () => toIsoDate(new Date());

export const changeSectionDefaults = (): ChangeSectionValues => ({
  sectionId: "",
  effectiveDate: today(),
  rollNo: "",
  reason: "",
});
export const transferDefaults = (): TransferValues => ({ toBranchId: "", effectiveDate: today(), reason: "" });
export const withdrawDefaults = (): WithdrawValues => ({ effectiveDate: today(), reason: "" });
