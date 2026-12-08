import { API_URL } from "@/config/env";
import { networkError } from "@/lib/api-error";
import { readJson, toApiError } from "@/lib/envelope";
import { getAccessToken, getActiveRoleHeader } from "@/lib/request-context";
import { useApiMutation } from "@/lib/use-api-mutation";

export interface FamilyChallanInput {
  /** Optional: one branch only. Omitted, every open invoice of the family (one header per branch). */
  branchId?: string;
  guardianId?: string;
  studentIds?: string[];
}

function fileNameFrom(disposition: string | null): string {
  const match = disposition && /filename="?([^";]+)"?/i.exec(disposition);
  return match ? match[1] : "family-challan.pdf";
}

async function fetchFamilyChallan(input: FamilyChallanInput): Promise<void> {
  const headers = new Headers({ "Content-Type": "application/json", Accept: "application/pdf, application/json" });
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const role = getActiveRoleHeader();
  if (role) headers.set("X-Active-Role", role);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/invoices/challans/family`, { method: "POST", headers, body: JSON.stringify(input) });
  } catch {
    throw networkError();
  }
  // Errors come back as the usual JSON envelope ("No open invoices found for these students", 404 ...).
  if (!res.ok) throw toApiError(res.status, await readJson(res));

  // Saved through a link: window.open after an await is blocked as a pop-up.
  const objectUrl = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = fileNameFrom(res.headers.get("Content-Disposition"));
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

/**
 * POST /invoices/challans/family: one PDF with the bank challans of every open
 * invoice of a guardian's children (or a set of sibling student IDs).
 */
export function useFamilyChallan() {
  return useApiMutation({
    mutationFn: fetchFamilyChallan,
    success: "Family challan downloaded",
  });
}
