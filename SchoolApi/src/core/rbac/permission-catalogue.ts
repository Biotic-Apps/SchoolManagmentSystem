export const PERMISSION_MODULES = [
  'dashboard',
  'schools',
  'branches',
  'users',
  'roles',
  'sessions',
  'classes',
  'admissions',
  'students',
  'guardians',
  'staff',
  'timetable',
  'diary',
  'activities',
  'notices',
  'attendance',
  'exams',
  'homework',
  'questions',
  'progress',
  'fees',
  'payroll',
  'expenses',
  'inventory',
  'health',
  'pickup',
  'messages',
  'meetings',
  'complaints',
  'certificates',
  'approvals',
  'reports',
  'settings',
  'profile',
] as const;

export const PERMISSION_ACTIONS = [
  'view',
  'add',
  'edit',
  'submit',
  'approve',
  'publish',
  'export',
  'delete',
] as const;

export const SPECIAL_PERMISSIONS = [
  'self.payroll.view',
  'teacherwork.proxy',
  'people.sensitive.view',
  'audit.view',
  'fees.concession.approve',
  // Phase 5 §E: data import for managed branches (principal) without full settings.edit.
  'settings.import',
  // The SMS relay phone: reads and acknowledges queued SMS (they hold sign-in and reset
  // codes). No default role has it; only Super Admin can grant it (role ceiling).
  'sms.relay',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];
export type SpecialPermission = (typeof SPECIAL_PERMISSIONS)[number];
export type ModulePermission = `${PermissionModule}.${PermissionAction}`;
export type PermissionKey = ModulePermission | SpecialPermission;

export const MODULE_PERMISSIONS: readonly ModulePermission[] =
  PERMISSION_MODULES.flatMap((module) =>
    PERMISSION_ACTIONS.map((action): ModulePermission => `${module}.${action}`),
  );

export const PERMISSION_CATALOGUE: readonly PermissionKey[] = [
  ...MODULE_PERMISSIONS,
  ...SPECIAL_PERMISSIONS,
];

/**
 * Actions that mean something for each module — the ones the API or web actually check.
 * The role editor only offers these; other `module.action` keys stay valid (old roles and
 * default grants may hold them) but are never shown as choices.
 */
export const MODULE_ACTIONS: Readonly<
  Record<PermissionModule, readonly PermissionAction[]>
> = {
  dashboard: ['view'],
  schools: ['view', 'add', 'edit', 'delete'],
  branches: ['view', 'add', 'edit', 'delete'],
  users: ['view', 'add', 'edit'],
  roles: ['view', 'add', 'edit', 'delete'],
  sessions: ['view', 'add', 'edit'],
  classes: ['view', 'add', 'edit', 'delete'],
  admissions: ['view', 'add', 'edit', 'approve'],
  students: ['view', 'add', 'edit'],
  guardians: ['view', 'add', 'edit'],
  staff: ['view', 'add', 'edit'],
  timetable: ['view', 'add', 'edit', 'publish'],
  diary: ['view', 'edit', 'approve', 'publish'],
  activities: ['view', 'add', 'edit', 'approve'],
  notices: ['view', 'add', 'edit', 'publish'],
  attendance: ['view', 'add', 'edit', 'submit', 'approve'],
  exams: ['view', 'add', 'edit', 'submit', 'approve', 'publish', 'delete'],
  homework: ['view', 'add', 'edit', 'submit', 'delete'],
  questions: ['view', 'add', 'edit', 'delete'],
  progress: ['view', 'edit'],
  fees: ['view', 'add', 'edit', 'approve'],
  payroll: ['view', 'add', 'edit', 'approve'],
  expenses: ['view', 'add', 'edit', 'submit', 'approve', 'delete'],
  inventory: ['view', 'add', 'edit'],
  health: ['view', 'edit', 'submit'],
  pickup: ['view', 'add', 'edit', 'approve'],
  messages: ['view', 'add'],
  meetings: ['view', 'add'],
  complaints: ['view', 'edit'],
  certificates: ['view', 'add', 'approve'],
  approvals: ['view', 'approve'],
  reports: ['view', 'export'],
  settings: ['view', 'edit'],
  profile: ['view'],
};

/** The keys the role editor offers: meaningful module actions plus the special keys. */
export const OFFERED_PERMISSIONS: readonly PermissionKey[] = [
  ...PERMISSION_MODULES.flatMap((module) =>
    MODULE_ACTIONS[module].map(
      (action): ModulePermission => `${module}.${action}`,
    ),
  ),
  ...SPECIAL_PERMISSIONS,
];
