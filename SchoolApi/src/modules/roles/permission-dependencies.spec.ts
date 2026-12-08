import { OFFERED_PERMISSIONS } from '../../core/rbac/permission-catalogue';
import { REPORTS } from '../reports/report-catalog';
import { permissionDependency } from './permission-dependencies';

describe('permissionDependency', () => {
  it('asks reports.view for every area view the catalogue checks', () => {
    const needed = REPORTS.map((r) => r.permission).filter(
      (key) => key !== 'reports.view',
    );
    expect(permissionDependency('reports.view')?.requires.sort()).toEqual(
      [...new Set(needed)].sort(),
    );
  });

  it('makes the students screen ask for sessions and classes', () => {
    expect(permissionDependency('students.view')?.requires).toEqual([
      'sessions.view',
      'classes.view',
    ]);
    expect(permissionDependency('students.edit')?.requires).toEqual(
      expect.arrayContaining(['students.view', 'sessions.view']),
    );
  });

  it('needs the module view for any other action', () => {
    expect(permissionDependency('fees.approve')?.requires).toEqual([
      'fees.view',
    ]);
    expect(permissionDependency('fees.view')).toBeUndefined();
    expect(permissionDependency('audit.view')).toBeUndefined();
  });

  it('only points at permissions the editor offers', () => {
    const offered = new Set<string>(OFFERED_PERMISSIONS);
    for (const key of OFFERED_PERMISSIONS)
      for (const dep of permissionDependency(key)?.requires ?? [])
        expect(offered).toContain(dep);
  });

  it('does not offer meaningless actions', () => {
    expect(OFFERED_PERMISSIONS).not.toContain('dashboard.archive');
    expect(OFFERED_PERMISSIONS).not.toContain('profile.publish');
    expect(OFFERED_PERMISSIONS).toContain('exams.publish');
  });
});
