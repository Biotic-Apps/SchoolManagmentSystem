import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { omit } from "@/lib/omit";
import { withRowFlash } from "@/lib/row-highlight";
import { useApiMutation } from "@/lib/use-api-mutation";
import { feesKeys } from "./keys";
import type { FeeHead, FeeHeadKind, FeePlan, FeePlanInput } from "./types";

export interface FeeHeadInput {
  schoolId: string;
  code: string;
  name: string;
  kind: FeeHeadKind;
  refundable: boolean;
}

export function useFeeHeads(schoolId: string | null) {
  return useQuery({
    queryKey: feesKeys.heads(schoolId),
    queryFn: async () => (await http.get<FeeHead[]>("/fee-heads", { schoolId })).data,
    enabled: !!schoolId,
  });
}

export function useCreateFeeHead() {
  return useApiMutation({
    mutationFn: withRowFlash(
      async (input: FeeHeadInput) => (await http.post<FeeHead>("/fee-heads", input)).data,
      (head) => head.id,
    ),
    invalidate: [feesKeys.all],
    success: "Fee head added",
    toastError: false,
  });
}

export function useUpdateFeeHead() {
  return useApiMutation({
    mutationFn: withRowFlash(
      async ({ id, input }: { id: string; input: Omit<FeeHeadInput, "schoolId"> }) =>
        (await http.patch<FeeHead>(`/fee-heads/${id}`, input)).data,
      (head) => head.id,
    ),
    invalidate: [feesKeys.all],
    success: "Fee head updated",
    toastError: false,
  });
}

/** Archive (no longer offered for plans, invoices, concessions) or restore a fee head. */
export function useFeeHeadStatus() {
  return useApiMutation({
    mutationFn: ({ id, archive }: { id: string; archive: boolean }) =>
      http.post<FeeHead>(`/fee-heads/${id}/${archive ? "archive" : "restore"}`),
    invalidate: [feesKeys.all],
    success: (_, vars) => (vars.archive ? "Fee head archived" : "Fee head restored"),
  });
}

export function useFeePlans(branchId: string | null, sessionId: string | null) {
  const params = { branchId, sessionId };
  return useQuery({
    queryKey: feesKeys.plans(params),
    queryFn: async () => (await http.get<FeePlan[]>("/fee-plans", params)).data,
    enabled: !!branchId && !!sessionId,
  });
}

export function useSaveFeePlan() {
  return useApiMutation({
    mutationFn: withRowFlash(
      async ({ id, input }: { id?: string; input: FeePlanInput }) =>
        (id
          ? await http.patch<FeePlan>(`/fee-plans/${id}`, omit(input, ["branchId", "sessionId", "classId"]))
          : await http.post<FeePlan>("/fee-plans", input)
        ).data,
      (plan, vars) => vars.id ?? plan.id,
    ),
    invalidate: [feesKeys.all, ["approvals"]],
    success: (_, vars) => (vars.id ? "Fee plan updated" : "Fee plan created"),
    toastError: false,
  });
}

export function useArchiveFeePlan() {
  return useApiMutation({
    mutationFn: (id: string) => http.post(`/fee-plans/${id}/archive`, {}),
    invalidate: [feesKeys.all],
    success: "Fee plan archived",
  });
}

export function useApproveFeePlan() {
  return useApiMutation({
    mutationFn: (id: string) => http.post(`/fee-plans/${id}/approve`),
    invalidate: [feesKeys.all, ["approvals"]],
    success: "Fee plan approved",
  });
}
