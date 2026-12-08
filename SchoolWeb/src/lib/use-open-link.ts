import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** The record id in `?open=<id>` (notification deep links), or null. Needs a Suspense boundary on the page. */
export function useOpenId(): string | null {
  return useSearchParams().get("open");
}

/**
 * Calls `show` once with the linked record when it has loaded, then drops `?open=` from the URL
 * so closing the drawer and reloading doesn't open it again.
 */
export function useShowLinked<T extends { id: string }>(record: T | null | undefined, show: (item: T) => void) {
  const router = useRouter();
  const pathname = usePathname();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!record || handled.current === record.id) return;
    handled.current = record.id;
    show(record);
    router.replace(pathname, { scroll: false });
  }, [record, show, router, pathname]);
}
