import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { fieldBase } from "./styles";

/**
 * Browser chrome that would otherwise leak into the field: Chrome's blue "x" in search boxes, number spinners
 * (they crowd narrow fields; the keyboard arrows still step), and a full-black date/time picker icon that
 * doesn't match the muted icons of our other fields.
 */
const nativeResets =
  "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none " +
  "[&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none " +
  "[&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-55 " +
  "hover:[&::-webkit-calendar-picker-indicator]:opacity-90 disabled:[&::-webkit-calendar-picker-indicator]:cursor-not-allowed";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, type = "text", ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(fieldBase, "h-11 sm:h-10", nativeResets, type === "number" && "[appearance:textfield]", className)}
      {...props}
    />
  );
});
