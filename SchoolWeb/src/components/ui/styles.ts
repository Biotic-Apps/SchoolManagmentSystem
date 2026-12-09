/** Keyboard focus for buttons, tabs and other non-text controls: a 2px brand outline 2px off the edge. */
export const focusRing =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/**
 * Text fields: 40px high (set by each field), 6px radius, neutral border, brand border + 3px soft ring on focus.
 * Text is 16px on phones (iOS zooms into anything smaller) and 14px from `sm` up.
 */
export const fieldBase =
  "w-full rounded-input border border-border-strong bg-surface px-3 text-base text-fg sm:text-body placeholder:text-fg-subtle outline-none " +
  "transition-[border-color,box-shadow,background-color,color] duration-(--dur-quick) ease-standard " +
  "hover:border-border-hover focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)] " +
  "disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-fg-muted disabled:hover:border-border-strong " +
  // Chrome paints autofilled fields pale blue/yellow; hold that background off so the field keeps its own look.
  "autofill:[transition:background-color_100000s_0s,color_100000s_0s] " +
  "aria-invalid:border-error aria-invalid:focus:border-error aria-invalid:focus:shadow-[0_0_0_3px_rgb(220_38_38/0.20)]";

/** The one card surface: white, 1px neutral border, 8px radius, no lift. */
export const cardSurface = "rounded-card border border-border bg-surface";

/**
 * Clickable card ONLY (a link/button or a card wrapping one): the border darkens and the card gets a light
 * shadow on hover. Never put this on a static card.
 */
export const cardInteractive =
  "transition-[border-color,box-shadow,background-color] duration-(--dur-quick) ease-standard cursor-pointer " +
  "hover:border-border-hover hover:shadow-md active:shadow-none";

/** Selected card / tile: light brand tint, brand border, darker brand text. */
export const cardSelected = "border-primary bg-primary-50 text-on-selected";

/** Floating layer (menus, popovers, selects): white, 1px border, 8px radius, menu shadow. */
export const overlaySurface = "rounded-card border border-border bg-surface shadow-md";

/** Radix open/close animation for menus, popovers and tooltips: fade + 4px move from the trigger's side (data-side). */
export const popMotion =
  "data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out";

/** Horizontal scroller with no visible scrollbar (chip rows, tab rows). */
export const hiddenScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
