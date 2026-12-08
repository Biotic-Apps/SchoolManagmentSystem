import type { ApprovalDecision } from "@/components/shared/ApprovalActions";

export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "RETURNED" | "CANCELLED";

export interface PersonRef {
  id: string;
  name: string;
}

export interface ApprovalStep {
  order: number;
  approverRole: string | null;
  approverUserId: string | null;
  /** This approver's limit (minor units); within it their approval is final. Null = no limit. */
  amountLimitMinor?: number | null;
  decision: ApprovalDecision | null;
  comment: string | null;
  decidedAt: string | null;
  /** The contract leaves the shape open; the API may send a user id or {id,name}. */
  decidedBy: PersonRef | string | null;
}

export interface ApprovalRequest {
  id: string;
  type: string;
  entityType: string;
  entityId: string;
  branchId: string | null;
  title: string;
  requestedBy: PersonRef;
  status: ApprovalStatus;
  currentStep: number;
  createdAt: string;
  amountMinor?: number | null;
  /** Not in the Phase 1 contract; Phase 2 types (CHILD_LINK, CONTACT_CHANGE, ...) are summarised from it when sent. */
  payload?: Record<string, unknown> | null;
  /** What the requester wrote when asking (leave, cancellation, refund…). */
  reason?: string | null;
  steps?: ApprovalStep[];
}

export interface DecideInput {
  decision: ApprovalDecision;
  comment?: string;
}
