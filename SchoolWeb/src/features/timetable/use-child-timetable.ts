import { labelFor } from "@/config/navigation";
import { useActiveChild } from "@/features/auth/use-active-child";
import { useBellScheduleQuery } from "./bell-api";
import { useMyWeek } from "./use-my-week";

export function useChildTimetable() {
  const child = useActiveChild();
  // The branch's working days (e.g. Mon–Sat), so a working Saturday shows even without lessons.
  const bell = useBellScheduleQuery(child?.branchId ?? null);
  const workingDays = bell.data?.workingDays?.length ? bell.data.workingDays : undefined;
  const mine = useMyWeek(child?.id ?? null, !!child, workingDays);
  const classLine = child ? [child.className, child.sectionName].filter(Boolean).join(" ") : "";
  return {
    ...mine,
    child,
    title: labelFor("PARENT", "timetable"),
    description: child ? `${child.name}${classLine ? ` · ${classLine}` : ""}` : undefined,
  };
}
