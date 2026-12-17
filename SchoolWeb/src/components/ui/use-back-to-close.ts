"use client";

import { useEffect } from "react";

const KEY = "eschoolLayer";
const stack: number[] = [];
let nextId = 1;
/** A closed layer's history entry waiting to be dropped (see cleanup). */
let pendingBack: ReturnType<typeof setTimeout> | null = null;

/**
 * Phones: the system Back button closes the top-most open dialog or sheet
 * instead of leaving the page. Opening pushes a same-URL history entry; Back
 * pops it and closes the layer through Radix's own Escape handling. Closing
 * the layer any other way removes the entry again.
 *
 * A layer that is swapped for another in the same render (e.g. a form dialog
 * replaced by its "saved" view) hands its entry to the new layer: dropping it
 * with history.back() would land after the new push and close the new layer.
 */
export function useBackToClose() {
  useEffect(() => {
    const id = nextId++;
    stack.push(id);
    const current = window.history.state?.[KEY] as number | undefined;
    if (pendingBack !== null && current !== undefined && !stack.includes(current)) {
      clearTimeout(pendingBack);
      pendingBack = null;
      window.history.replaceState({ ...window.history.state, [KEY]: id }, "");
    } else {
      window.history.pushState({ ...window.history.state, [KEY]: id }, "");
    }
    let popped = false;

    const onPopState = () => {
      if (stack[stack.length - 1] !== id || window.history.state?.[KEY] === id) return;
      popped = true;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    };
    window.addEventListener("popstate", onPopState);

    return () => {
      window.removeEventListener("popstate", onPopState);
      stack.splice(stack.indexOf(id), 1);
      // Closed by a button, Escape or a click outside: drop our entry, unless a
      // layer opening in the same commit takes it over first.
      if (!popped && window.history.state?.[KEY] === id) {
        if (pendingBack !== null) clearTimeout(pendingBack);
        pendingBack = setTimeout(() => {
          pendingBack = null;
          if (window.history.state?.[KEY] === id) window.history.back();
        }, 0);
      }
    };
  }, []);
}

/**
 * Renders nothing; place it inside Radix `Content`, which mounts only while the
 * layer is open (a closed dialog's `DialogContent` wrapper still renders).
 */
export function BackToClose() {
  useBackToClose();
  return null;
}
