import { roleLabel } from "@/config/roles";
import { formatMoney } from "@/lib/format";
import type { ApprovalRequest, ApprovalStep } from "./types";

export function approverLabel(step: ApprovalStep): string {
  if (step.approverRole) return roleLabel(step.approverRole);
  return step.approverUserId ? "Named approver" : "Approver";
}

export function decidedByName(value: ApprovalStep["decidedBy"]): string | null {
  if (!value) return null;
  return typeof value === "string" ? null : value.name;
}

/**
 * Order of the step whose approval completes the request, mirroring the API's
 * nextTransition: an approver with a limit is final when the amount is within
 * it (or unknown); an approver without a limit passes on to the next step, if
 * any. Steps after it are only used for larger amounts.
 */
export function finalStepOrder(request: ApprovalRequest): number | null {
  const steps = [...(request.steps ?? [])].sort((a, b) => a.order - b.order);
  const amount = request.amountMinor ?? null;
  const final = steps.find((step, index) => {
    const limit = step.amountLimitMinor ?? null;
    if (limit === null) return index === steps.length - 1;
    return amount === null || amount <= limit;
  });
  return final?.order ?? null;
}

/** Badge status for a step: its decision, else waiting on the current step, queued after it, or not needed. */
export function stepStatus(step: ApprovalStep, request: ApprovalRequest): string {
  if (step.decision) return step.decision;
  const final = finalStepOrder(request);
  if (final !== null && step.order > final) return "NOT_NEEDED";
  return request.status === "PENDING" && step.order === request.currentStep ? "PENDING" : "WAITING";
}

/** "Final approval up to Rs 10,000" for a limited approver; null otherwise. */
export function stepLimitLabel(step: ApprovalStep): string | null {
  if (step.amountLimitMinor === null || step.amountLimitMinor === undefined) return null;
  return `Final approval up to ${formatMoney(step.amountLimitMinor)}`;
}
