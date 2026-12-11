import type { AuditService } from '../../../core/audit/audit.service';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { FeeHeadsService } from './fee-heads.service';

const head = {
  id: 'h1',
  schoolId: 's1',
  code: 'TUITON',
  name: 'Tuiton fee',
  kind: 'RECURRING',
  refundable: false,
  system: false,
  status: 'ACTIVE',
  createdAt: new Date(),
  updatedAt: new Date(),
};

function setup(
  found: Partial<typeof head> | null = head,
  plans: { name: string }[] = [],
) {
  const feeHead = {
    findUnique: jest
      .fn()
      .mockResolvedValue(found ? { ...head, ...found } : null),
    update: jest.fn().mockImplementation(({ data }: { data: object }) => ({
      ...head,
      ...found,
      ...Object.fromEntries(
        Object.entries(data).filter(([, v]) => v !== undefined),
      ),
    })),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const feePlan = { findMany: jest.fn().mockResolvedValue(plans) };
  const branch = { count: jest.fn().mockResolvedValue(1) };
  const prisma = { feeHead, feePlan, branch } as unknown as PrismaService;
  const audit = { stage: jest.fn() } as unknown as AuditService;
  return { service: new FeeHeadsService(prisma, audit), feeHead, feePlan };
}

const scope = {
  guardian: false,
  branchIds: new Set(['b1']),
  canReadSchool: () => true,
  canManageSchool: () => true,
  assertReadSchool: () => undefined,
} as unknown as Scope;

describe('FeeHeadsService edit and archive (audit L8)', () => {
  it('fixes a typo in the name and code', async () => {
    const { service, feeHead } = setup();
    const dto = await service.update(scope, 'h1', {
      code: ' tuition ',
      name: ' Tuition fee ',
    });
    expect(feeHead.update).toHaveBeenCalledWith({
      where: { id: 'h1' },
      data: {
        code: 'TUITION',
        name: 'Tuition fee',
        kind: undefined,
        refundable: undefined,
      },
    });
    expect(dto).toMatchObject({ code: 'TUITION', name: 'Tuition fee' });
  });

  it('refuses a reserved system code', async () => {
    const { service, feeHead } = setup();
    await expect(
      service.update(scope, 'h1', { code: 'activity' }),
    ).rejects.toThrow(/reserved/);
    expect(feeHead.update).not.toHaveBeenCalled();
  });

  it('never changes a system head', async () => {
    const { service, feeHead } = setup({ system: true });
    await expect(
      service.update(scope, 'h1', { name: 'Trips' }),
    ).rejects.toThrow(/System fee heads/);
    await expect(service.archive(scope, 'h1')).rejects.toThrow(
      /System fee heads/,
    );
    expect(feeHead.update).not.toHaveBeenCalled();
    expect(feeHead.updateMany).not.toHaveBeenCalled();
  });

  it('archives a head no live plan uses', async () => {
    const { service, feeHead, feePlan } = setup();
    const dto = await service.archive(scope, 'h1');
    expect(feePlan.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: { not: 'ARCHIVED' },
          items: { some: { feeHeadId: 'h1' } },
        },
      }),
    );
    expect(feeHead.updateMany).toHaveBeenCalledWith({
      where: { id: 'h1', status: 'ACTIVE' },
      data: { status: 'ARCHIVED' },
    });
    expect(dto.status).toBe('ARCHIVED');
  });

  it('refuses to archive a head a live plan still bills', async () => {
    const { service, feeHead } = setup(head, [{ name: 'Grade 1 plan' }]);
    await expect(service.archive(scope, 'h1')).rejects.toThrow(
      /still used by the fee plan "Grade 1 plan"/,
    );
    expect(feeHead.updateMany).not.toHaveBeenCalled();
  });

  it('restores an archived head', async () => {
    const { service, feeHead } = setup({ status: 'ARCHIVED' });
    const dto = await service.restore(scope, 'h1');
    expect(feeHead.updateMany).toHaveBeenCalledWith({
      where: { id: 'h1', status: 'ARCHIVED' },
      data: { status: 'ACTIVE' },
    });
    expect(dto.status).toBe('ACTIVE');
  });

  it('hides heads of a school the caller cannot read', async () => {
    const { service } = setup();
    const outsider = {
      ...scope,
      canReadSchool: () => false,
    } as unknown as Scope;
    await expect(service.archive(outsider, 'h1')).rejects.toThrow(/not found/i);
  });
});
