"use client";

import { useEffect } from "react";
import "./globals.css";

/**
 * Last-resort boundary for errors in the root layout or providers (audit W1). It replaces the root
 * layout, so it renders its own document and keeps to plain markup (no providers are mounted).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-full bg-background font-sans text-body text-fg antialiased">
        <title>Something went wrong · eSchool</title>
        <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
          <p className="text-label font-semibold text-primary">eSchool</p>
          <h1 className="text-xl font-semibold">Something went wrong</h1>
          <p className="max-w-md text-label text-fg-muted">
            The app couldn&apos;t start. Please try again; if it keeps happening, reload the page.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white"
            >
              Try again
            </button>
            {/* A plain link: a full page load re-creates the root layout from scratch. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="rounded-lg border border-border px-4 py-2 text-sm font-semibold">
              Home page
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
