"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { FormAlert } from "@/components/shared/FormAlert";
import { SegmentedControl } from "@/components/shared/SegmentedControl";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { BrandLogo } from "@/features/branding/components/BrandLogo";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import {
  fetchFormConfig,
  submitApplication,
  checkStatus,
  type FormConfig,
  type ApplicationResult,
  type ApplicationStatus,
} from "./api";
import { FIELD_IDS, firstInvalid, validateApplication, type ApplicationErrors, type ApplicationField } from "./validate";

/** `DOCUMENTS_PENDING` → `Documents pending`. */
function statusLabel(status: string): string {
  const words = status.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const GENDER_OPTIONS = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "OTHER", label: "Other" },
];

const RELATION_OPTIONS = [
  { value: "FATHER", label: "Father" },
  { value: "MOTHER", label: "Mother" },
  { value: "GUARDIAN", label: "Guardian" },
  { value: "OTHER", label: "Other" },
];

/**
 * Today in the school's time zone. `toISOString()` is UTC, so between 00:00 and 05:00 PKT the
 * date picker refused today's date (audit W13); the API's NotFutureDate also uses school time.
 */
function schoolToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** One id per filled-in form: the API returns the first application for a repeated id. */
function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

// ── Field wrapper ───────────────────────────────────────────
function Field({
  id,
  label,
  required,
  error,
  className,
  children,
}: {
  /** The id of the input inside, so the label is linked to it. */
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="text-label font-medium text-fg">
        {label}
        {required ? (
          <span aria-hidden className="ml-0.5 text-error">
            *
          </span>
        ) : (
          <span className="font-normal text-fg-muted"> (optional)</span>
        )}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-caption font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}

// ── Main page ───────────────────────────────────────────────
export default function PublicAdmissionPage() {
  const params = useParams<{ schoolCode: string }>();
  const schoolCode = params.schoolCode;

  const [tab, setTab] = useState<"apply" | "status">("apply");
  const [config, setConfig] = useState<FormConfig | null>(null);
  const [configError, setConfigError] = useState("");
  const [loading, setLoading] = useState(true);

  // Form state
  const [branchId, setBranchId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [classId, setClassId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("");
  const [previousSchool, setPreviousSchool] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianRelation, setGuardianRelation] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [guardianCnic, setGuardianCnic] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ApplicationErrors>({});
  // A state flag alone lets a fast double Enter submit twice before React re-renders (audit W13).
  const inFlight = useRef(false);
  const requestId = useRef<string | null>(null);
  // Honeypot: hidden from people, so it stays empty; the API refuses it when a bot fills it.
  const honeypot = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ApplicationResult | null>(null);

  // Status checker
  const [statusQuery, setStatusQuery] = useState("");
  const [statusPhone, setStatusPhone] = useState("");
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [statusResult, setStatusResult] = useState<ApplicationStatus | null>(null);

  // Filter sessions by branch
  const filteredSessions = useMemo(
    () => (config?.sessions ?? []).filter((s) => s.branchId === branchId),
    [config?.sessions, branchId],
  );

  useEffect(() => {
    fetchFormConfig(schoolCode)
      .then(setConfig)
      .catch((err) => setConfigError(err.message))
      .finally(() => setLoading(false));
  }, [schoolCode]);

  // A fixed field loses its message as soon as it changes.
  const clearError = (field: ApplicationField) => {
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  };
  const invalidProps = (field: ApplicationField) =>
    fieldErrors[field] ? { "aria-invalid": true, "aria-describedby": `${FIELD_IDS[field]}-error` } : {};

  // Reset session when branch changes
  const handleBranchChange = (value: string) => {
    setBranchId(value);
    setSessionId("");
    clearError("branchId");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    setSubmitError("");
    const errors = validateApplication(
      {
        branchId,
        sessionId,
        classId,
        firstName,
        lastName,
        dob,
        gender,
        guardianName,
        guardianRelation,
        guardianPhone,
        guardianEmail,
        guardianCnic,
      },
      schoolToday(),
    );
    setFieldErrors(errors);
    const first = firstInvalid(errors);
    if (first) {
      document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }
    inFlight.current = true;
    requestId.current ??= newRequestId();
    setSubmitting(true);
    try {
      const data = {
        branchId,
        sessionId,
        classId,
        child: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          dob,
          gender,
          previousSchool: previousSchool.trim() || undefined,
        },
        guardians: [
          {
            name: guardianName.trim(),
            relation: guardianRelation,
            phone: guardianPhone.trim(),
            email: guardianEmail.trim() || undefined,
            cnic: guardianCnic.replace(/-/g, "").trim() || undefined,
            isPrimary: true,
          },
        ],
        notes: notes.trim() || undefined,
        clientRequestId: requestId.current,
        website: honeypot.current?.value || undefined,
      };
      const res = await submitApplication(schoolCode, data);
      setResult(res);
      // The next application (another child) is a new form.
      requestId.current = null;
    } catch (err: unknown) {
      // Keep the id: a retry after a timeout returns the application if the first try did create it.
      setSubmitError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleStatusCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError("");
    setStatusResult(null);
    setStatusLoading(true);
    try {
      const res = await checkStatus(schoolCode, statusQuery.trim(), statusPhone.trim());
      setStatusResult(res);
    } catch (err: unknown) {
      // Wrong number or phone answer the same way on purpose.
      setStatusError(
        err instanceof Error && !/not found/i.test(err.message)
          ? err.message
          : "No application matches this reference and phone. Check both and try again.",
      );
    } finally {
      setStatusLoading(false);
    }
  };

  // ── Loading / error states ──────────────────────────────
  if (loading) {
    return (
      <div role="status" aria-label="Loading the admission form" className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex items-center gap-3">
          <Skeleton className="size-12 rounded-card" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }

  if (configError || !config) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="flex max-w-md flex-col items-center gap-4 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-surface-sunken">
            <AlertCircle className="size-8 text-fg-muted" aria-hidden />
          </span>
          <h1 className="text-card-title font-semibold text-fg">School not found</h1>
          <p className="text-body text-fg-muted">
            {configError || "Could not load school information. Please check the URL and try again."}
          </p>
        </div>
      </div>
    );
  }

  // ── Success state ───────────────────────────────────────
  if (result) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4 py-10">
        <Card className="flex w-full max-w-md flex-col items-center gap-6 p-6 text-center sm:p-8">
          <span className="grid size-14 place-items-center rounded-full bg-success-soft">
            <CheckCircle2 className="size-7 text-success" aria-hidden />
          </span>
          <div className="flex flex-col gap-2">
            <h1 className="text-[20px] font-semibold leading-7 text-fg">Application submitted</h1>
            <p className="text-body text-fg-muted">
              Your admission application has been received successfully.
            </p>
          </div>
          <div className="w-full rounded-card border border-border bg-surface-muted p-4">
            <div className="flex flex-col gap-3 text-left">
              <div className="flex items-center justify-between gap-3">
                <span className="text-label text-fg-muted">Reference</span>
                <span className="font-mono font-semibold text-fg">{result.publicRef}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-label text-fg-muted">Application no.</span>
                <span className="text-fg">{result.applicationNo}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-label text-fg-muted">Student name</span>
                <span className="text-fg">{result.childName}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-label text-fg-muted">Class</span>
                <span className="text-fg">{result.className}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-label text-fg-muted">Status</span>
                <StatusBadge status={result.status} label={statusLabel(result.status)} />
              </div>
            </div>
          </div>
          <p className="text-caption text-fg-muted">
            Please save your application reference <strong className="font-mono">{result.publicRef}</strong>. You need it
            and the guardian phone to check your status later.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setResult(null);
              setTab("status");
              setStatusQuery(result.publicRef || result.applicationNo);
              setStatusPhone(guardianPhone);
            }}
          >
            Check status
          </Button>
        </Card>
      </div>
    );
  }

  // ── Main form view ──────────────────────────────────────
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-6 flex items-center gap-4">
        <BrandLogo logoUrl={config.school.logoUrl} size="lg" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-[20px] font-semibold leading-7 tracking-[-0.01em] text-fg sm:text-page-title">
            {config.school.name}
          </h1>
          <p className="text-label text-fg-muted">
            Online admission application
            {config.school.address && <span className="hidden sm:inline"> · {config.school.address}</span>}
          </p>
        </div>
      </header>

      <SegmentedControl
        label="What would you like to do?"
        options={[
          { id: "apply", name: "Apply now" },
          { id: "status", name: "Check status" },
        ]}
        value={tab}
        onChange={(value) => setTab(value as "apply" | "status")}
        className="mb-6 flex w-full"
      />

      {/* ── Status checker tab ───────────────────────────── */}
      {tab === "status" && (
        <Card className="p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-1">
            <h2 className="text-card-title font-semibold text-fg">Check application status</h2>
            <p className="text-caption text-fg-muted">Use the reference shown after you applied and the guardian phone.</p>
          </div>
          <form onSubmit={handleStatusCheck} className="flex flex-col gap-4">
            <Field id="adm-application-number" label="Application reference" required>
              <Input
                id="adm-application-number"
                placeholder="e.g. K7Q4-M9XP-2H3D (older applications: APP-2026-0001)"
                value={statusQuery}
                onChange={(e) => setStatusQuery(e.target.value)}
                required
              />
            </Field>
            <Field id="adm-guardian-phone" label="Guardian phone" required>
              <Input
                id="adm-guardian-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="The phone number given on the application"
                value={statusPhone}
                onChange={(e) => setStatusPhone(e.target.value)}
                required
              />
            </Field>
            <Button type="submit" loading={statusLoading} className="sm:self-start">
              Check status
            </Button>
          </form>

          {statusError && (
            <div className="mt-4">
              <FormAlert message={statusError} />
            </div>
          )}

          {statusResult && (
            <div className="mt-4 rounded-card border border-border bg-surface-muted p-4">
              <div className="flex flex-col gap-3">
                {statusResult.publicRef && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-label text-fg-muted">Reference</span>
                    <span className="font-mono font-semibold text-fg">{statusResult.publicRef}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-label text-fg-muted">Application no.</span>
                  <span className="text-fg">{statusResult.applicationNo}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-label text-fg-muted">Student name</span>
                  <span className="text-fg">{statusResult.childName}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-label text-fg-muted">Class</span>
                  <span className="text-fg">{statusResult.className}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-label text-fg-muted">Status</span>
                  <StatusBadge status={statusResult.status} label={statusLabel(statusResult.status)} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-label text-fg-muted">Applied on</span>
                  <span className="text-fg">
                    {new Date(statusResult.createdAt).toLocaleDateString("en-PK", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </span>
                </div>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* ── Application form tab ─────────────────────────── */}
      {tab === "apply" && (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
          <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
            <label htmlFor="website">Leave this field empty</label>
            <input ref={honeypot} id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>
          {/* Branch, session, class */}
          <Card className="p-4 sm:p-6">
            <h2 className="mb-4 text-card-title font-semibold text-fg">Admission details</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field id="adm-branch" label="Branch" required error={fieldErrors.branchId}>
                <Select value={branchId} onValueChange={handleBranchChange} required>
                  <SelectTrigger id="adm-branch" {...invalidProps("branchId")}>
                    <SelectValue placeholder="Select branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {config.branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field id="adm-academic-session" label="Academic session" required error={fieldErrors.sessionId}>
                <Select
                  value={sessionId}
                  onValueChange={(value) => {
                    setSessionId(value);
                    clearError("sessionId");
                  }}
                  disabled={!branchId}
                  required
                >
                  <SelectTrigger id="adm-academic-session" {...invalidProps("sessionId")}>
                    <SelectValue placeholder={branchId ? "Select session" : "Select branch first"} />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredSessions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field id="adm-class" label="Class" required error={fieldErrors.classId}>
                <Select
                  value={classId}
                  onValueChange={(value) => {
                    setClassId(value);
                    clearError("classId");
                  }}
                  required
                >
                  <SelectTrigger id="adm-class" {...invalidProps("classId")}>
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    {config.classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </Card>

          {/* Student info */}
          <Card className="p-4 sm:p-6">
            <h2 className="mb-4 text-card-title font-semibold text-fg">Student</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="adm-first-name" label="First name" required error={fieldErrors.firstName}>
                <Input
                  id="adm-first-name"
                  value={firstName}
                  onChange={(e) => {
                    setFirstName(e.target.value);
                    clearError("firstName");
                  }}
                  {...invalidProps("firstName")}
                  placeholder="First name"
                  required
                  maxLength={60}
                />
              </Field>
              <Field id="adm-last-name" label="Last name" required error={fieldErrors.lastName}>
                <Input
                  id="adm-last-name"
                  value={lastName}
                  onChange={(e) => {
                    setLastName(e.target.value);
                    clearError("lastName");
                  }}
                  {...invalidProps("lastName")}
                  placeholder="Last name"
                  required
                  maxLength={60}
                />
              </Field>
              <Field id="adm-date-of-birth" label="Date of birth" required error={fieldErrors.dob}>
                <Input
                  id="adm-date-of-birth"
                  type="date"
                  value={dob}
                  max={schoolToday()}
                  onChange={(e) => {
                    setDob(e.target.value);
                    clearError("dob");
                  }}
                  {...invalidProps("dob")}
                  required
                />
              </Field>
              <Field id="adm-gender" label="Gender" required error={fieldErrors.gender}>
                <Select
                  value={gender}
                  onValueChange={(value) => {
                    setGender(value);
                    clearError("gender");
                  }}
                  required
                >
                  <SelectTrigger id="adm-gender" {...invalidProps("gender")}>
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDER_OPTIONS.map((g) => (
                      <SelectItem key={g.value} value={g.value}>
                        {g.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="adm-previous-school" label="Previous school" className="sm:col-span-2">
                <Input
                  id="adm-previous-school"
                  value={previousSchool}
                  onChange={(e) => setPreviousSchool(e.target.value)}
                  placeholder="Name of previous school (if any)"
                  maxLength={150}
                />
              </Field>
            </div>
          </Card>

          {/* Guardian info */}
          <Card className="p-4 sm:p-6">
            <h2 className="mb-4 text-card-title font-semibold text-fg">Parent or guardian</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="adm-guardian-name" label="Guardian name" required error={fieldErrors.guardianName}>
                <Input
                  id="adm-guardian-name"
                  value={guardianName}
                  onChange={(e) => {
                    setGuardianName(e.target.value);
                    clearError("guardianName");
                  }}
                  {...invalidProps("guardianName")}
                  placeholder="Full name"
                  required
                  minLength={2}
                  maxLength={100}
                />
              </Field>
              <Field id="adm-relation" label="Relation" required error={fieldErrors.guardianRelation}>
                <Select
                  value={guardianRelation}
                  onValueChange={(value) => {
                    setGuardianRelation(value);
                    clearError("guardianRelation");
                  }}
                  required
                >
                  <SelectTrigger id="adm-relation" {...invalidProps("guardianRelation")}>
                    <SelectValue placeholder="Select relation" />
                  </SelectTrigger>
                  <SelectContent>
                    {RELATION_OPTIONS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="adm-phone-number" label="Phone number" required error={fieldErrors.guardianPhone}>
                <Input
                  id="adm-phone-number"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={guardianPhone}
                  onChange={(e) => {
                    setGuardianPhone(e.target.value);
                    clearError("guardianPhone");
                  }}
                  placeholder="e.g. 03001234567"
                  required
                  maxLength={20}
                  {...invalidProps("guardianPhone")}
                />
              </Field>
              <Field id="adm-email" label="Email" error={fieldErrors.guardianEmail}>
                <Input
                  id="adm-email"
                  type="email"
                  value={guardianEmail}
                  onChange={(e) => {
                    setGuardianEmail(e.target.value);
                    clearError("guardianEmail");
                  }}
                  {...invalidProps("guardianEmail")}
                  placeholder="email@example.com"
                  maxLength={254}
                />
              </Field>
              <Field id="adm-cnic" label="CNIC" className="sm:col-span-2" error={fieldErrors.guardianCnic}>
                <Input
                  id="adm-cnic"
                  inputMode="numeric"
                  {...invalidProps("guardianCnic")}
                  value={guardianCnic}
                  onChange={(e) => {
                    setGuardianCnic(e.target.value);
                    clearError("guardianCnic");
                  }}
                  placeholder="e.g. 35202-1234567-1"
                  maxLength={15}
                />
              </Field>
            </div>
          </Card>

          {/* Notes */}
          <Card className="p-4 sm:p-6">
            <h2 className="mb-4 text-card-title font-semibold text-fg">Anything else <span className="font-normal text-fg-muted">(optional)</span></h2>
            <Textarea
              aria-label="Additional notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any additional information you would like to share..."
              maxLength={2000}
              rows={3}
            />
          </Card>

          {/* Submit */}
          {submitError && (
            <FormAlert message={submitError} />
          )}

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            Submit application
          </Button>

          {config.school.phone && (
            <p className="text-center text-caption text-fg-muted">
              Need help? Contact us at{" "}
              <a href={`tel:${config.school.phone}`} className="font-medium text-primary underline-offset-4 hover:underline">
                {config.school.phone}
              </a>
              {config.school.email && (
                <>
                  {" "}or{" "}
                  <a href={`mailto:${config.school.email}`} className="font-medium text-primary underline-offset-4 hover:underline">
                    {config.school.email}
                  </a>
                </>
              )}
            </p>
          )}
        </form>
      )}

      {/* Footer */}
      <footer className="mt-8 border-t border-border pt-4 text-center text-caption text-fg-muted">
        Powered by eSchool
      </footer>
    </div>
  );
}
