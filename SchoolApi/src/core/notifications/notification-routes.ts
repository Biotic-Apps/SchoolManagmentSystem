/**
 * In-app path a notification opens (`data.route`), matching the web portal
 * routes (docs/navigation.md). Worked out when the inbox is read, from the
 * category, the ids in `data` and the reader's active role, so notifications
 * stored before routes existed deep-link too. A `route` already in `data`
 * wins.
 */
type Data = Record<string, unknown>;

const id = (data: Data, key: string): string | null => {
  const value = data[key];
  return typeof value === 'string' && /^[\w-]+$/.test(value) ? value : null;
};

/** `path?open=<id>` (the page opens that record's drawer), or the list when there is no id. */
const withOpen = (path: string, recordId: string | null): string =>
  recordId ? `${path}?open=${recordId}` : path;

function parentRoute(category: string, data: Data): string | null {
  switch (category) {
    case 'MESSAGE': {
      const thread = id(data, 'threadId');
      return thread ? `/messages?open=${thread}` : '/messages';
    }
    // "Messages, Notices & Requests": `?tab=` opens the right tab.
    case 'NOTICE':
      return '/messages?tab=notices';
    case 'APPROVAL':
      // Decisions on the parent's own requests (leave, early leave, health changes…) are under Requests.
      return '/messages?tab=requests';
    case 'PICKUP':
      // Early-leave requests live under Requests; people and departures on the child profile.
      return id(data, 'earlyLeaveId') ? '/messages?tab=requests' : '/students';
    case 'HEALTH':
    case 'STUDENTS':
      return '/students';
    case 'ACTIVITY':
    case 'CONSENT':
    case 'TIMETABLE':
      return '/timetable';
    case 'EXAM':
    case 'RESULT':
      return '/progress';
    case 'ATTENDANCE':
    case 'LEAVE':
      return '/attendance';
    case 'DIARY':
      return '/diary';
    case 'FEE':
      return '/fees';
    case 'CERTIFICATE':
      return '/certificates';
    case 'MEETING':
      return withOpen('/meetings', id(data, 'meetingId'));
    case 'COMPLAINT': {
      const complaint = id(data, 'complaintId');
      return complaint ? `/complaints?open=${complaint}` : '/complaints';
    }
    default:
      return null;
  }
}

function staffRoute(category: string, data: Data): string | null {
  switch (category) {
    case 'MESSAGE': {
      const thread = id(data, 'threadId');
      return thread ? `/messages?open=${thread}` : '/messages';
    }
    case 'APPROVAL':
      return withOpen('/approvals', id(data, 'approvalId'));
    case 'LEAVE':
      return '/approvals';
    case 'EXAM': {
      const exam = id(data, 'examId');
      return exam ? `/exams/${exam}` : '/exams';
    }
    case 'RESULT':
      return '/exams';
    case 'PAYROLL':
      // Payslip notices carry only the month; run notices carry the run.
      return id(data, 'runId') ? '/payroll' : '/my-salary';
    case 'ROLE': {
      const branch = id(data, 'branchId');
      return branch ? `/branches?open=${branch}` : '/dashboard';
    }
    case 'NOTICE':
      return 'backupId' in data ? '/settings' : '/notices';
    case 'ACTIVITY':
    case 'CONSENT':
      return '/activities';
    case 'STUDENTS': {
      const student = id(data, 'studentId');
      return student ? `/students/${student}` : '/students';
    }
    case 'ATTENDANCE':
      return '/attendance';
    case 'DIARY':
      return '/diary';
    case 'COMPLAINT': {
      const complaint = id(data, 'complaintId');
      return complaint ? `/complaints?open=${complaint}` : '/complaints';
    }
    case 'MEETING':
      return withOpen('/meetings', id(data, 'meetingId'));
    case 'HEALTH':
      return withOpen('/health', id(data, 'incidentId'));
    case 'PICKUP':
      return withOpen('/pickup', id(data, 'earlyLeaveId'));
    case 'FEE':
      return '/fees';
    case 'EXPENSE':
      return '/expenses';
    case 'INVENTORY':
      return '/inventory';
    case 'CERTIFICATE':
      return '/certificates';
    case 'TIMETABLE':
      return '/timetable';
    default:
      return null;
  }
}

export function notificationRoute(
  category: string,
  data: unknown,
  activeRole: string,
): string | null {
  const values: Data =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Data)
      : {};
  return activeRole === 'PARENT'
    ? parentRoute(category, values)
    : staffRoute(category, values);
}

/** `data` with a `route` added when one is known (an existing route is kept). */
export function withRoute(
  category: string,
  data: unknown,
  activeRole: string,
): unknown {
  const base =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Data)
      : null;
  if (base && typeof base.route === 'string') return data;
  const route = notificationRoute(category, data, activeRole);
  if (!route) return data;
  return { ...(base ?? {}), route };
}
