import {
  PERMISSION_MODULES,
  type PermissionKey,
} from '../../core/rbac/permission-catalogue';
import { REPORTS } from '../reports/report-catalog';

export interface PermissionDependency {
  /** Other keys this permission needs before it is useful. */
  requires: PermissionKey[];
  /** Why, in the role editor's words. */
  reason: string;
}

/** Each report also needs its area's view permission (see report-catalog canRunReport()). */
const REPORT_VIEWS = [
  ...new Set(
    REPORTS.map((report) => report.permission).filter(
      (key) => key !== 'reports.view',
    ),
  ),
];

/** Screens that load other modules' data (the students page picks a session and class first). */
const SCREEN_NEEDS: Partial<Record<string, PermissionDependency>> = {
  students: {
    requires: ['sessions.view', 'classes.view'],
    reason: 'The Students page picks a session and class first',
  },
};

/**
 * What a permission silently relies on: any action needs the module's view; reports need
 * each area's view; some screens load other modules. Shared by the role editor hints.
 */
export function permissionDependency(
  key: PermissionKey,
): PermissionDependency | undefined {
  const [module, action] = key.split('.');
  if (key === 'reports.view') {
    return {
      requires: REPORT_VIEWS,
      reason:
        'Each report also needs the view permission of its area (attendance, exams, fees, payroll, expenses, inventory)',
    };
  }
  // Special keys (teacherwork.proxy, audit.view) stand alone.
  if (!(PERMISSION_MODULES as readonly string[]).includes(module))
    return undefined;
  const requires = new Set<PermissionKey>();
  const reasons: string[] = [];
  if (action !== 'view') {
    requires.add(`${module}.view` as PermissionKey);
    reasons.push(`Needs View ${module} to open the screen`);
  }
  const screen = SCREEN_NEEDS[module];
  if (screen) {
    screen.requires.forEach((dep) => requires.add(dep));
    reasons.push(screen.reason);
  }
  if (requires.size === 0) return undefined;
  return { requires: [...requires], reason: reasons.join('; ') };
}
