import { cn } from "@/lib/cn";
import { EMPTY_VALUE, formatMoney } from "@/lib/format";

interface MoneyTextProps {
  amountMinor: number | null | undefined;
  currency?: string;
  className?: string;
  /**
   * Drop ".00" on whole rupees. Off by default: MoneyText mostly renders table
   * cells and totals, where every amount must show two decimals so the column
   * lines up and "Rs 3,552" never sits under "Rs 5,000.50" (audit W18).
   */
  compact?: boolean;
}

export function MoneyText({ amountMinor, currency = "PKR", className, compact = false }: MoneyTextProps) {
  const text =
    amountMinor === null || amountMinor === undefined
      ? EMPTY_VALUE
      : formatMoney(amountMinor, currency, { fixed: !compact });
  return <span className={cn("tabular-nums", className)}>{text}</span>;
}
