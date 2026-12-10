"use client";

import { useEffect } from "react";

const KEY = "eschoolLayer";
const stack: number[] = [];
let nextId = 1;

/**
 * Phones: the system Back button closes the top-most open dialog or sheet
 * instead of leaving the page. Opening pushes a same-URL history entry; Back
 * pops it and closes the layer through Radix's own Escape handling. Closing
 * the layer any other way removes the entry again.
 */
export function useBackToClose() {
  useEffect(() => {
    const id = nextId++;
    stack.push(id);
    window.history.pushState({ ...window.history.state, [KEY]: id }, "");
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
      // Closed by a button, Escape or a click outside: drop our entry.
      if (!popped && window.history.state?.[KEY] === id) window.history.back();
    };
  }, []);
}
