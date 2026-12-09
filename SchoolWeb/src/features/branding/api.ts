import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/http";
import type { Branding } from "./types";

export const brandingKeys = {
  all: ["branding"] as const,
  school: (schoolId: string | null) => ["branding", schoolId] as const,
};

/**
 * Public branding; without a school id the API answers with the only active school, else the default eSchool branding.
 * `undefined` means the school is not known yet (useSessionSchoolId): wait instead of fetching twice (audit W8).
 */
export function useBranding(schoolId: string | null | undefined, initialData?: Branding | null) {
  return useQuery({
    queryKey: brandingKeys.school(schoolId ?? null),
    queryFn: async () => (await http.get<Branding>("/branding", { schoolId })).data,
    // Server-rendered answer (sign-in pages): painted on first render, no refetch while fresh.
    initialData: initialData ?? undefined,
    enabled: schoolId !== undefined,
    staleTime: 5 * 60_000,
    retry: false,
  });
}
