import { z } from "zod";
import { optionalText, requiredText } from "@/lib/validation";
import { unknownPlaceholders } from "./options";
import type { GenerateHrLetterInput, HrLetterTemplate, HrLetterTemplateInput, HrLetterType } from "./types";

export const generateLetterSchema = z.object({
  templateId: z.string().min(1, "Choose a template"),
  subject: optionalText(200),
  effectiveDate: z.string().refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: "Pick a date" }),
});

export type GenerateLetterFormValues = z.infer<typeof generateLetterSchema>;

export const generateLetterDefaults = (): GenerateLetterFormValues => ({
  templateId: "",
  subject: "",
  effectiveDate: "",
});

export function toGenerateInput(values: GenerateLetterFormValues): GenerateHrLetterInput {
  return {
    templateId: values.templateId,
    subject: values.subject.trim() || undefined,
    effectiveDate: values.effectiveDate || undefined,
  };
}

// ── Templates ──

export const templateSchema = z.object({
  type: z.string().min(1, "Choose the letter type"),
  title: requiredText("the title", 200).refine((v) => v.length >= 2, { message: "Use at least 2 characters" }),
  bodyTemplate: z
    .string()
    .trim()
    .min(10, "Write the letter text (at least 10 characters)")
    .max(10000, "Use at most 10000 characters")
    .superRefine((value, ctx) => {
      const unknown = unknownPlaceholders(value);
      if (unknown.length > 0) {
        ctx.addIssue({
          code: "custom",
          message: `Unknown placeholders: ${unknown.map((name) => `{{${name}}}`).join(", ")}`,
        });
      }
    }),
});

export type TemplateFormValues = z.infer<typeof templateSchema>;

export const templateDefaults = (template?: HrLetterTemplate | null): TemplateFormValues => ({
  type: template?.type ?? "",
  title: template?.title ?? "",
  bodyTemplate: template?.bodyTemplate ?? "",
});

export function toTemplateInput(values: TemplateFormValues): HrLetterTemplateInput {
  return {
    type: values.type as HrLetterType,
    title: values.title.trim(),
    bodyTemplate: values.bodyTemplate.trim(),
  };
}
