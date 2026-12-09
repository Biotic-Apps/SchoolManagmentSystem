"use client";

import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ComponentRef,
} from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/cn";
import { hiddenScrollbar } from "./styles";
import { useTabIndicator } from "./use-tab-indicator";

/** Lets a panel know whether it mounted with the tabs (first render: no fade) or by switching (fade). */
const TabsMountedContext = createContext<(() => boolean) | null>(null);

export const Tabs = forwardRef<
  ComponentRef<typeof TabsPrimitive.Root>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.Root>
>(function Tabs(props, ref) {
  const mounted = useRef(false);
  const [isMounted] = useState(() => () => mounted.current);
  useEffect(() => {
    mounted.current = true;
  }, []);
  return (
    <TabsMountedContext.Provider value={isMounted}>
      <TabsPrimitive.Root ref={ref} {...props} />
    </TabsMountedContext.Provider>
  );
});

/**
 * Fades whichever edge of a horizontal scroller still has content past it, so a tab row that is wider than a phone
 * reads as "scroll for more" instead of a clipped label. No visible scrollbar.
 */
function useEdgeFade(ref: { current: HTMLElement | null }) {
  const [edges, setEdges] = useState({ start: false, end: false });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => {
      const max = node.scrollWidth - node.clientWidth;
      const start = node.scrollLeft > 1;
      const end = max - node.scrollLeft > 1;
      setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    update();
    node.addEventListener("scroll", update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(node);
    return () => {
      node.removeEventListener("scroll", update);
      resize.disconnect();
    };
  }, [ref]);
  return edges;
}

const FADE = {
  start: "[mask-image:linear-gradient(to_right,transparent,black_28px)]",
  end: "[mask-image:linear-gradient(to_left,transparent,black_28px)]",
  both: "[mask-image:linear-gradient(to_right,transparent,black_28px,black_calc(100%-28px),transparent)]",
};

/** Underline tabs: 40px row, 1px divider under the whole row, a 2px brand bar under the active tab. */
export const TabsList = forwardRef<
  ComponentRef<typeof TabsPrimitive.List>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(function TabsList({ className, children, ...props }, ref) {
  const { listRef, style, animated } = useTabIndicator<HTMLDivElement>();
  const edges = useEdgeFade(listRef);
  const fade = edges.start && edges.end ? FADE.both : edges.start ? FADE.start : edges.end ? FADE.end : undefined;
  return (
    <TabsPrimitive.List
      ref={(node) => {
        listRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      data-indicator={style ? "" : undefined}
      className={cn(
        "group/tabs relative flex w-full max-w-full items-stretch gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--border)] sm:gap-2",
        hiddenScrollbar,
        fade,
        className,
      )}
      {...props}
    >
      {style && (
        <span
          aria-hidden
          style={{ ...style, height: 2 }}
          className={cn(
            "pointer-events-none absolute bottom-0 left-0 top-auto rounded-full bg-primary will-change-transform",
            animated && "transition-[transform,width] duration-(--dur-standard) ease-standard motion-reduce:transition-none",
          )}
        />
      )}
      {children}
    </TabsPrimitive.List>
  );
});

export const TabsTrigger = forwardRef<
  ComponentRef<typeof TabsPrimitive.Trigger>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(function TabsTrigger({ className, ...props }, ref) {
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        "relative z-[1] inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap px-2.5 text-label font-medium text-fg-muted transition-colors duration-(--dur-quick) sm:h-10 sm:px-2",
        "hover:text-fg data-[state=active]:text-primary data-[state=active]:shadow-[inset_0_-2px_0_var(--primary)] group-data-[indicator]/tabs:data-[state=active]:shadow-none",
        "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
        "outline-none focus-visible:rounded-input focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
        className,
      )}
      {...props}
    />
  );
});

export const TabsContent = forwardRef<
  ComponentRef<typeof TabsPrimitive.Content>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(function TabsContent({ className, ...props }, ref) {
  const isMounted = useContext(TabsMountedContext);
  // Decided once at mount: panels shown with the page appear as-is; switching to a panel fades it in.
  const [fade] = useState(() => isMounted?.() ?? false);
  return (
    <TabsPrimitive.Content
      ref={ref}
      className={cn("mt-4 outline-none", fade && "data-[state=active]:animate-fade-in", className)}
      {...props}
    />
  );
});
