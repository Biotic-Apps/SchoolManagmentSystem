import { useMemo } from "react";
import type { Option } from "@/components/shared/OptionSelect";
import { useCan } from "@/features/auth/use-can";
import { useUsers } from "@/features/users/api";
import { OPTIONS_PAGE } from "@/config/options";
import { paginationFrom } from "@/lib/pagination";
import { useListState } from "@/lib/use-list-state";
import { useAuditList } from "./api";

type AuditFilters = { actorId?: string; action?: string; from?: string; to?: string };

/**
 * Areas of the audit log, covering every action prefix the API writes. A value ending in "."
 * matches every action of that area; comma-separated values match any of them.
 */
const AUDIT_AREAS: [string, string][] = [
  ["activity.", "Activities"],
  ["application.,enquiry.", "Admissions & enquiries"],
  ["approval.", "Approvals"],
  ["asset.,inventory.,inventory_item.,stock.,vendor.,purchase_order.,purchase_request.", "Inventory & purchasing"],
  ["attendance.,staff_attendance.", "Attendance"],
  ["backup.", "Backups"],
  ["branch.", "Branches"],
  ["calendar.,session.,term.", "Sessions & calendar"],
  ["certificate.", "Certificates"],
  ["class.,section.,subject.,room.", "Classes & subjects"],
  ["complaints.", "Complaints"],
  ["concession.", "Concessions"],
  ["diary.", "Diary"],
  ["document.,file.", "Files & documents"],
  ["exam.,marks.,grading.,test.,promotion.", "Exams & results"],
  ["expense.,expense_category.,income.,income_category.", "Expenses & income"],
  ["fee_plan.,fee_head.,dues.,collection.", "Fee plans & dues"],
  ["guardian.,child_link.", "Guardians"],
  ["health.", "Health"],
  ["hr_letter.,hr_letter_template.,leave.,probation.", "HR & leave"],
  ["import.", "Data import"],
  ["invoice.", "Invoices"],
  ["meetings.", "Meetings"],
  ["messages.,notice.,notification.", "Messages & notices"],
  ["payment.,payments.", "Payments"],
  ["payroll.", "Payroll"],
  ["pickup.", "Pickup"],
  ["progress.,skills.", "Progress"],
  ["refund.", "Refunds"],
  ["report.", "Reports & exports"],
  ["role.", "Roles"],
  ["school.", "Schools"],
  ["settings.", "Settings"],
  ["auth.", "Sign-in & security"],
  ["staff.", "Staff"],
  ["student.,transfer.", "Students"],
  ["support.", "Support"],
  ["timetable.", "Timetable"],
  ["user.", "Users"],
];

export const AUDIT_AREA_OPTIONS: Option[] = AUDIT_AREAS.map(([id, name]) => ({ id, name })).sort((a, b) =>
  a.name.localeCompare(b.name),
);

/** Filterable, paginated list of every audit entry in the viewer's scope. */
export function useAuditListPage() {
  const can = useCan();
  const list = useListState<AuditFilters>({});
  // GET /audit has no free-text search.
  const query = useAuditList({ ...list.params, search: undefined });
  const users = useUsers({ ...OPTIONS_PAGE }, can("users.view"));
  const userOptions: Option[] = useMemo(
    () =>
      (users.data?.data ?? []).map((user) => ({
        id: user.id,
        name: user.email ? `${user.name} (${user.email})` : user.name,
      })),
    [users.data],
  );

  return {
    list,
    query,
    userOptions,
    rows: query.data?.data,
    pagination: paginationFrom(query.data?.meta, list.setPage),
    isFiltered: Object.values(list.filters).some(Boolean),
  };
}
