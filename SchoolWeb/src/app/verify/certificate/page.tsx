import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Verify a certificate",
  robots: { index: false, follow: false },
};

/**
 * Landing page for "verify at …/verify" (audit W3): type the serial printed on the certificate.
 * A plain GET form, so it works without JavaScript; the serial comes back as ?serial= and is sent on
 * to /verify/certificate/<serial>, the same page the certificate's QR code opens.
 */
export default async function VerifyCertificateLanding({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = (await searchParams).serial;
  const serial = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 64);
  if (serial) redirect(`/verify/certificate/${encodeURIComponent(serial)}`);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-border bg-background p-6 shadow-sm">
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <ShieldCheck aria-hidden className="size-4" />
          Certificate verification
        </p>
        <h1 className="mt-2 text-xl font-semibold">Check a certificate</h1>
        <p className="mt-2 text-sm text-fg-muted">
          Enter the serial number printed on the certificate, or scan its QR code with your phone camera.
        </p>
        <form method="get" action="/verify/certificate" className="mt-6 flex flex-col gap-3">
          <label htmlFor="serial" className="text-sm font-medium">
            Serial number
          </label>
          <input
            id="serial"
            name="serial"
            required
            maxLength={64}
            autoComplete="off"
            spellCheck={false}
            className="h-10 rounded-lg border border-border-strong bg-surface px-3 font-mono text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
          <Button type="submit">Verify</Button>
        </form>
      </section>
    </main>
  );
}
