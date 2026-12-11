import type { ParentLogin } from "@/features/guardians/types";
import type { SchoolDocument } from "@/features/documents/types";
import type { PaymentMethod } from "@/features/fees/types";
import type { ChildInput, Gender, GuardianEntry, MedicalInfo } from "@/features/people/types";

export type EnquiryStatus = "NEW" | "CONTACTED" | "CONVERTED" | "CLOSED";

export type ApplicationStatus =
  | "SUBMITTED"
  | "DOCUMENTS_PENDING"
  | "TEST_SCHEDULED"
  | "TEST_COMPLETED"
  | "OFFERED"
  | "WAITLISTED"
  | "REJECTED"
  | "CONFIRMED"
  | "ENROLLED"
  | "EXPIRED"
  | "WITHDRAWN";

export interface Enquiry {
  id: string;
  branchId: string;
  sessionId: string;
  classId: string;
  className: string;
  childName: string;
  dob: string | null;
  guardianName: string;
  phone: string;
  email: string | null;
  source: string | null;
  notes: string | null;
  followUpDate: string | null;
  status: EnquiryStatus;
  createdAt: string;
}

export interface EnquiryInput {
  branchId: string;
  sessionId: string;
  classId: string;
  childName: string;
  dob?: string;
  guardianName: string;
  phone: string;
  email?: string;
  source?: string;
  notes?: string;
  followUpDate?: string;
}

export interface ConvertEnquiryInput {
  gender: Gender;
  dob?: string;
}

export interface EnquiryUpdate {
  status?: EnquiryStatus;
  notes?: string | null;
  followUpDate?: string | null;
}

export interface ApplicationInput {
  branchId: string;
  sessionId: string;
  classId: string;
  child: ChildInput;
  guardians: GuardianEntry[];
  medical?: MedicalInfo;
  notes?: string;
}

export interface ApplicationTest {
  scheduledAt: string;
  venue: string | null;
  score: number | null;
  maxScore: number | null;
  remarks: string | null;
}

export interface Application extends ApplicationInput {
  id: string;
  applicationNo: string;
  /** Random reference the family uses to check the status online. */
  publicRef?: string | null;
  status: ApplicationStatus;
  className: string;
  waitlistPosition: number | null;
  test: ApplicationTest | null;
  documents: SchoolDocument[];
  decisionReason: string | null;
  /** Recorded by the office at confirmation (not a finance entry). */
  admissionFee?: AdmissionFeeRecord | null;
  studentId: string | null;
  createdAt: string;
}

export type Decision = "OFFER" | "WAITLIST" | "REJECT";

export type AdmissionFeeStatus = "PAID" | "WAIVED" | "PENDING";

export interface AdmissionFeeRecord {
  status: AdmissionFeeStatus;
  /** How a paid fee was received (older records may not have it). */
  method?: PaymentMethod;
  reference?: string;
  amountMinor?: number;
}

export interface ConfirmInput {
  admissionFee: { status: AdmissionFeeStatus; method?: PaymentMethod; reference?: string; amountMinor?: number };
  sectionId: string;
  admissionDate: string;
}

export interface TestInput {
  scheduledAt: string;
  venue?: string;
  notes?: string;
}

export interface TestResultInput {
  score: number;
  maxScore: number;
  remarks?: string;
}

/** POST /admissions/applications/:id/confirm */
export interface ConfirmedAdmission {
  application: Application;
  studentId: string;
  admissionNo: string;
  /** Guardian sign-ins made at admission; temporary passwords are shown once. */
  parentLogins: ParentLogin[];
}
