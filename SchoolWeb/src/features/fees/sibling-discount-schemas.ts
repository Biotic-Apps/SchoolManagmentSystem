import { z } from "zod";

export const siblingDiscountSchema = z.object({
  childIndex: z.coerce
    .number({ invalid_type_error: "Enter the child number, e.g. 2" })
    .int("Enter a whole number, e.g. 2")
    .min(2, "Must be 2 or higher")
    .max(20, "At most 20"),
  percentOff: z.coerce
    .number({ invalid_type_error: "Enter the discount, e.g. 10" })
    .int("Enter a whole percent, e.g. 10 (no decimals)")
    .min(1, "At least 1%")
    .max(100, "At most 100%"),
});

export type SiblingDiscountFormValues = z.infer<typeof siblingDiscountSchema>;

export const SIBLING_DISCOUNT_DEFAULTS: SiblingDiscountFormValues = {
  childIndex: 2,
  percentOff: 10,
};
