import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginPanel } from "@/features/auth/components/LoginPanel";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      {/* The sign-in form is rendered in the browser; without JavaScript the page would be blank. */}
      <noscript>
        <p className="mx-auto mt-16 max-w-md px-6 text-center text-body text-fg">
          Sign-in needs JavaScript. Turn on JavaScript in your browser, then reload this page.
        </p>
      </noscript>
      <Suspense>
        <LoginPanel />
      </Suspense>
    </>
  );
}
