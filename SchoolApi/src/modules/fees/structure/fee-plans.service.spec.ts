import type { AuditService } from '../../../core/audit/audit.service';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import type { FeeAccessService } from '../shared/fee-access.service';
import type { FeePlanReader } from './fee-plan-reader.service';
import { FeePlansService } from './fee-plans.service';

const plan = {
  id: 'transport',
  schoolId: 's1',
  branchId: 'b1',
  sessionId: 'sess',
  classId: 'grade-1',
  status: 'DRAFT',
  revision: 1,
  createdById: 'accountant',
  updatedById: null,
  lateFeeMinor: null,
  lateFeeAfterDays: null,
  items: [{ feeHeadId: 'bus', amountMinor: 120_000n }],
};

function setup(other: { name: string } | null) {
  const feePlan = {
    findFirst: jest.fn().mockResolvedValue(other),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const prisma = { feePlan } as unknown as PrismaService;
  const reader = {
    find: jest.fn().mockResolvedValue(plan),
    toDtos: jest.fn().mockResolvedValue([{ id: plan.id }]),
  } as unknown as FeePlanReader;
  const access = {
    manageBranch: jest.fn().mockResolvedValue({ id: 'b1', schoolId: 's1' }),
  } as unknown as FeeAccessService;
  const service = new FeePlansService(prisma, reader, access, {
    stage: jest.fn(),
  } as unknown as AuditService);
  return { service, feePlan };
}

const principal = { id: 'principal' } as AuthUser;
const scope = {} as Scope;

describe('FeePlansService one plan per class (audit F-08)', () => {
  it('refuses to approve a second live plan for the same class and session', async () => {
    const { service, feePlan } = setup({ name: 'Grade 1 Tuition' });
    await expect(service.approve(principal, scope, plan.id)).rejects.toThrow(
      /already has the fee plan "Grade 1 Tuition"/,
    );
    expect(feePlan.updateMany).not.toHaveBeenCalled();
    expect(feePlan.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sessionId: 'sess',
          classId: 'grade-1',
          status: { not: 'ARCHIVED' },
          id: { not: plan.id },
        },
      }),
    );
  });

  it('approves the only plan of the class', async () => {
    const { service, feePlan } = setup(null);
    await service.approve(principal, scope, plan.id);
    expect(feePlan.updateMany).toHaveBeenCalled();
  });
});
