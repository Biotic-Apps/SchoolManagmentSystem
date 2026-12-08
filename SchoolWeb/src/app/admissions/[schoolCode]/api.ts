import { API_URL } from "@/config/env";

const BASE = `${API_URL}/public/admissions`;

export interface PublicSchoolInfo {
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
}

export interface PublicBranch {
  id: string;
  code: string;
  name: string;
}

export interface PublicClass {
  id: string;
  name: string;
  levelOrder: number;
}

export interface PublicSession {
  id: string;
  name: string;
  branchId: string;
}

export interface FormConfig {
  school: PublicSchoolInfo;
  branches: PublicBranch[];
  classes: PublicClass[];
  sessions: PublicSession[];
}

export interface ApplicationResult {
  applicationNo: string;
  /** Random reference the family uses to check the status. */
  publicRef: string;
  childName: string;
  className: string;
  status: string;
  createdAt: string;
}

export interface ApplicationStatus {
  applicationNo: string;
  publicRef: string | null;
  childName: string;
  className: string;
  status: string;
  createdAt: string;
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json();
  if (!res.ok) {
    const msg = body?.error?.message || body?.message || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return body.data as T;
}

export async function fetchFormConfig(schoolCode: string): Promise<FormConfig> {
  const res = await fetch(`${BASE}/schools/${encodeURIComponent(schoolCode)}/form-config`);
  return json<FormConfig>(res);
}

export async function submitApplication(
  schoolCode: string,
  data: Record<string, unknown>,
): Promise<ApplicationResult> {
  const res = await fetch(`${BASE}/schools/${encodeURIComponent(schoolCode)}/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return json<ApplicationResult>(res);
}

/** Application numbers look like APP-2026-0001; anything else is sent as the reference. */
const APPLICATION_NO = /^APP-/i;

/**
 * Needs the application reference (or, for older applications, the number) and a guardian phone
 * given on the form; the child name comes back masked.
 */
export async function checkStatus(
  schoolCode: string,
  referenceOrNumber: string,
  guardianPhone: string,
): Promise<ApplicationStatus> {
  const lookup = APPLICATION_NO.test(referenceOrNumber)
    ? { applicationNo: referenceOrNumber }
    : { reference: referenceOrNumber };
  const res = await fetch(`${BASE}/schools/${encodeURIComponent(schoolCode)}/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...lookup, guardianPhone }),
  });
  return json<ApplicationStatus>(res);
}
