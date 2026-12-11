import type { Option } from "@/components/shared/OptionSelect";
import { useFeeHeads } from "./structure-api";

/**
 * Fee heads a plan, one-off invoice or concession may use, as select options
 * "Tuition (TUITION)": archived and system heads are refused by the API.
 */
export function useFeeHeadOptions(schoolId: string | null): Option[] {
  const heads = useFeeHeads(schoolId);
  return (heads.data ?? [])
    .filter((head) => !head.system && head.status !== "ARCHIVED")
    .map((head) => ({ id: head.id, name: `${head.name} (${head.code})` }));
}
