import { z } from "zod";
import type { ReportCardTemplate, ReportCardTemplateInput } from "./types";

/** Sizes the report-card PDF prints; the API refuses anything else. */
export const PAPER_SIZES = ["A4", "Letter", "Legal"] as const;
type PaperSize = (typeof PAPER_SIZES)[number];

/** Templates saved before sizes were checked may hold any text: they print (and edit) as A4. */
const knownPaperSize = (value: string): PaperSize =>
  (PAPER_SIZES as readonly string[]).includes(value) ? (value as PaperSize) : "A4";

export const templateSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  branchId: z.string().uuid().optional().or(z.literal("")),
  isDefault: z.boolean(),
  layout: z.object({
    orientation: z.enum(["portrait", "landscape"]),
    paperSize: z.enum(PAPER_SIZES, { message: "Choose a paper size" }),
  }),
  header: z.object({
    showLogo: z.boolean(),
    schoolName: z.string().max(200).optional().or(z.literal("")),
    subtitle: z.string().max(300).optional().or(z.literal("")),
    address: z.string().max(300).optional().or(z.literal("")),
    phone: z.string().max(50).optional().or(z.literal("")),
  }),
  showGradingScale: z.boolean(),
  showSkills: z.boolean(),
  showRemarks: z.boolean(),
  showAttendance: z.boolean(),
  showPosition: z.boolean(),
  signatures: z.array(z.string()),
  remarkLabels: z.array(z.string()).optional(),
  footerText: z.string().max(300).optional().or(z.literal("")),
});

export type TemplateFormValues = z.infer<typeof templateSchema>;

const DEFAULTS: TemplateFormValues = {
  name: "",
  branchId: "",
  isDefault: false,
  layout: { orientation: "portrait", paperSize: "A4" },
  header: { showLogo: true, schoolName: "", subtitle: "", address: "", phone: "" },
  showGradingScale: true,
  showSkills: true,
  showRemarks: true,
  showAttendance: false,
  showPosition: true,
  signatures: ["Class teacher", "Principal", "Parent / guardian"],
  remarkLabels: [],
  footerText: "",
};

/** Map an API template to form values for editing. */
export function templateToValues(t: ReportCardTemplate): TemplateFormValues {
  return {
    name: t.name,
    branchId: t.branchId ?? "",
    isDefault: t.isDefault,
    layout: { orientation: t.layout.orientation, paperSize: knownPaperSize(t.layout.paperSize) },
    header: {
      // Default on: templates saved before the option count as showing the logo.
      showLogo: t.header.showLogo !== false,
      schoolName: t.header.schoolName ?? "",
      subtitle: t.header.subtitle ?? "",
      address: t.header.address ?? "",
      phone: t.header.phone ?? "",
    },
    showGradingScale: t.showGradingScale,
    showSkills: t.showSkills,
    showRemarks: t.showRemarks,
    showAttendance: t.showAttendance,
    showPosition: t.showPosition,
    signatures: t.signatures,
    remarkLabels: t.remarkLabels ?? [],
    footerText: t.footerText ?? "",
  };
}

/** Map form values to the API input shape. */
export function valuesToInput(v: TemplateFormValues): ReportCardTemplateInput {
  return {
    name: v.name,
    branchId: v.branchId || undefined,
    isDefault: v.isDefault,
    layout: v.layout,
    header: v.header,
    showGradingScale: v.showGradingScale,
    showSkills: v.showSkills,
    showRemarks: v.showRemarks,
    showAttendance: v.showAttendance,
    showPosition: v.showPosition,
    signatures: v.signatures.filter(Boolean),
    remarkLabels: v.remarkLabels?.filter(Boolean),
    // "" clears the footer on edit (the API stores blank as none).
    footerText: v.footerText?.trim() ?? "",
  };
}

export { DEFAULTS as templateDefaults };
