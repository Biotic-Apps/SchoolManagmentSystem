import type { AuditService } from '../../core/audit/audit.service';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { SequenceService } from '../../core/sequences/sequence.service';
import type { ApplicantNotifier } from './applicant-notifier';
import type { ApplicationAccessService } from './application-access.service';
import { ApplicationWorkflowService } from './application-workflow.service';

function setup() {
  const update = jest.fn().mockRejectedValue(new Error('stop after checks'));
  const service = new ApplicationWorkflowService(
    { admissionApplication: { update } } as unknown as PrismaService,
    {
      loadIn: jest.fn().mockResolvedValue({ id: 'app', status: 'SUBMITTED' }),
    } as unknown as ApplicationAccessService,
    {} as SequenceService,
    { notify: jest.fn() } as unknown as ApplicantNotifier,
    { stage: jest.fn() } as unknown as AuditService,
  );
  return { service, update };
}

const user = { id: 'principal' } as AuthUser;
const scope = {} as Scope;
const DAY = 24 * 60 * 60 * 1000;

describe('ApplicationWorkflowService.scheduleTest', () => {
  it('refuses a test date on an earlier day (live QA)', async () => {
    const { service, update } = setup();
    const lastWeek = new Date(Date.now() - 7 * DAY).toISOString();
    await expect(
      service.scheduleTest(user, scope, 'app', { scheduledAt: lastWeek }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'The test date cannot be in the past',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('accepts a future date', async () => {
    const { service, update } = setup();
    const nextWeek = new Date(Date.now() + 7 * DAY).toISOString();
    await expect(
      service.scheduleTest(user, scope, 'app', { scheduledAt: nextWeek }),
    ).rejects.toThrow('stop after checks');
    expect(update).toHaveBeenCalled();
  });
});
