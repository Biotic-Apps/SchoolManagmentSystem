import { Scope } from '../../../core/rbac/scope/scope';
import { PeriodsService } from './periods.service';

const parentOf = (schoolId: string) =>
  Scope.createLimited({
    schoolIds: [],
    branchIds: [],
    sectionIds: [],
    memberSchoolIds: [schoolId],
    memberBranchIds: [],
    guardian: true,
    studentIds: ['st'],
  });

describe('bell schedule / periods read access (audit S17)', () => {
  it('lets a parent read any branch of their own school', () => {
    expect(() =>
      PeriodsService.assertReadable(parentOf('s1'), {
        id: 'b2',
        schoolId: 's1',
      }),
    ).not.toThrow();
  });

  it("hides another school's branch from a parent", () => {
    expect(() =>
      PeriodsService.assertReadable(parentOf('s1'), {
        id: 'b9',
        schoolId: 's2',
      }),
    ).toThrow('Branch');
  });

  it('keeps the branch check for staff', () => {
    const teacher = Scope.createLimited({
      schoolIds: [],
      branchIds: [],
      sectionIds: ['sec'],
      memberSchoolIds: ['s1'],
      memberBranchIds: ['b1'],
    });
    expect(() =>
      PeriodsService.assertReadable(teacher, { id: 'b2', schoolId: 's1' }),
    ).toThrow();
  });
});
