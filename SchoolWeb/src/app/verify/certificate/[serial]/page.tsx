import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { CircleAlert, CircleCheck, CircleX, ShieldCheck } from "lucide-react";
import { formatDate } from "@/lib/format";

// Public page behind the QR / "verify at" link printed on certificates (proxy.ts lists /verify as public).
// The API answer (GET /certificates/verify/:serial, @Public) is JSON; this renders it for people.

export const metadata: Metadata = {
  title: "Certificate verification",
  robots: { index: false, follow: false },
};

const API_URL = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

const TYPE_LABELS: Record<string, string> = {
  SCHOOL_LEAVING: "School leaving certificate",
  TRANSFER: "Transfer certificate",
  CHARACTER: "Character certificate",
  ATTENDANCE: "Attendance certificate",
  ACHIEVEMENT: "Certificate of achievement",
};

interface Verification {
  valid: boolean;
  type: string | null;
  studentName: string | null;
  issuedOn: string | null;
}

type Outcome = { kind: "result"; data: Verification } | { kind: "error" };

/** Only our reverse proxy's right-most X-Forwarded-For entry is trusted (same rule as server/upstream.ts). */
async function forwardedFor(): Promise<Record<string, string>> {
  const list = ((await headers()).get("x-forwarded-for") ?? "").split(",").map((v) => v.trim()).filter(Boolean);
  const last = list.at(-1);
  return last && /^[0-9a-fA-F:.]{2,45}$/.test(last) ? { "X-Forwarded-For": last } : {};
}

async function verify(serial: string): Promise<Outcome> {
  try {
    const response = await fetch(`${API_URL}/certificates/verify/${encodeURIComponent(serial)}`, {
      headers: { Accept: "application/json", ...(await forwardedFor()) },
      cache: "no-store",
    });
    if (!response.ok) return { kind: "error" };
    const body = (await response.json()) as { data?: Verification };
    return body.data ? { kind: "result", data: body.data } : { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}

export default async function CertificateVerifyPage({ params }: PageProps<"/verify/certificate/[serial]">) {
  const { serial: raw } = await params;
  const serial = decodeURIComponent(raw).slice(0, 64);
  const outcome = await verify(serial);
  const valid = outcome.kind === "result" && outcome.data.valid;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-md rounded-dialog border border-border bg-surface p-6 shadow-xs sm:p-8">
        <p className="flex items-center gap-2 text-caption font-medium text-fg-muted">
          <ShieldCheck aria-hidden className="size-4" />
          Certificate verification
        </p>
        <p className="mt-1 break-all font-mono text-label text-fg">{serial}</p>

        {outcome.kind === "error" ? (
          <div className="mt-6 flex flex-col gap-2">
            <h1 className="flex items-center gap-2 text-card-title font-semibold text-fg">
              <CircleAlert aria-hidden className="size-5 text-warning" />
              Could not check this certificate
            </h1>
            <p className="text-label text-fg-muted">
              The verification service did not answer. Please try again in a few minutes.
            </p>
          </div>
        ) : valid ? (
          <div className="mt-6 flex flex-col gap-4">
            <div className="flex items-center gap-3 rounded-card border border-success-border bg-success-soft px-4 py-3">
              <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
              <h1 className="text-card-title font-semibold text-success">Valid certificate</h1>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-label">
              <dt className="text-fg-muted">Type</dt>
              <dd className="text-fg">{TYPE_LABELS[outcome.data.type ?? ""] ?? outcome.data.type}</dd>
              <dt className="text-fg-muted">Student</dt>
              <dd className="font-medium text-fg">{outcome.data.studentName}</dd>
              <dt className="text-fg-muted">Issued on</dt>
              <dd className="tabular-nums text-fg">{formatDate(outcome.data.issuedOn)}</dd>
            </dl>
            <p className="text-caption text-fg-muted">
              This confirms an original certificate issued by the school with this serial number.
            </p>
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-3">
            <div className="flex items-center gap-3 rounded-card border border-error-border bg-error-soft px-4 py-3">
              <CircleX aria-hidden className="size-5 shrink-0 text-error" />
              <h1 className="text-card-title font-semibold text-error">Not a valid certificate</h1>
            </div>
            <p className="text-label text-fg-muted">
              No issued certificate has this serial number. Check the number printed on the certificate, or contact the
              school office.
            </p>
          </div>
        )}

        <Link
          href="/verify/certificate"
          className="mt-6 inline-flex text-label font-medium text-primary underline-offset-4 hover:underline"
        >
          Check another certificate
        </Link>
      </section>
    </main>
  );
}
