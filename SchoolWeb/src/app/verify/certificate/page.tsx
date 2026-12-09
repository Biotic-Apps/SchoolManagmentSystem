import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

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
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-md rounded-dialog border border-border bg-surface p-6 shadow-xs sm:p-8">
        <p className="flex items-center gap-2 text-caption font-medium text-fg-muted">
          <ShieldCheck aria-hidden className="size-4" />
          Certificate verification
        </p>
        <h1 className="mt-2 text-[20px] font-semibold leading-7 tracking-[-0.01em] text-fg">Check a certificate</h1>
        <p className="mt-1 text-label text-fg-muted">
          Enter the serial number printed on the certificate, or scan its QR code with your phone camera.
        </p>
        <form method="get" action="/verify/certificate" className="mt-6 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="serial" className="text-label font-medium text-fg">
              Serial number
            </label>
            <Input
              id="serial"
              name="serial"
              required
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              placeholder="e.g. CERT-ACHIEVEMENT-2026-0001"
              className="font-mono"
            />
          </div>
          <Button type="submit" className="w-full">
            Verify
          </Button>
        </form>
      </section>
    </main>
  );
}
