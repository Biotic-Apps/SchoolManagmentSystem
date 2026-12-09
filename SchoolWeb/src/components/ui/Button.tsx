import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";
import { focusRing } from "./styles";

const buttonVariants = cva(
  // 6px radius, 14px medium label, 16px icons. Phones get 44px targets; desktop 36/40px.
  "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-input font-medium " +
    "transition-[background-color,border-color,color,box-shadow] duration-(--dur-quick) ease-standard " +
    `disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 ${focusRing}`,
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary shadow-xs hover:bg-primary-hover active:bg-primary-active",
        secondary:
          "border border-border-strong bg-surface text-fg shadow-xs hover:bg-surface-muted hover:border-border-hover active:bg-surface-sunken [&_svg]:text-fg-muted",
        ghost: "text-fg hover:bg-surface-sunken active:bg-neutral-border [&_svg]:text-fg-muted",
        danger: "bg-error text-white shadow-xs hover:bg-[color-mix(in_srgb,var(--error)_88%,black)] active:bg-[color-mix(in_srgb,var(--error)_80%,black)]",
      },
      size: {
        sm: "h-9 px-3 text-label sm:h-8",
        md: "h-11 px-3.5 text-label sm:h-9",
        lg: "h-11 px-4 text-label sm:h-10",
        icon: "size-11 sm:size-9",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild, loading, disabled, children, type, ...props },
  ref,
) {
  if (asChild) {
    return (
      <Slot ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? (
        <>
          {/* Label stays in the layout (and the accessible name) but hidden, so the width doesn't change. */}
          <span className="inline-flex items-center gap-2 opacity-0">{children}</span>
          <span className="absolute inset-0 grid place-items-center">
            <Spinner />
          </span>
        </>
      ) : (
        children
      )}
    </button>
  );
});
