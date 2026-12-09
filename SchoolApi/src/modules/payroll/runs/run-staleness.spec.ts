import type { AuditService } from '../../../core/audit/audit.service';
import {
  assertCalculatedAfterMonthEnd,
  assertMonthOpen,
  assertRunFresh,
  markRunsStale,
  staleInputs,
} from './run-staleness';

type Db = Parameters<typeof staleInputs>[0];

const run = (calculatedAt: Date | null) => ({
  id: 'run-1',
  branchId: 'branch-1',
  month: '2026-12',
  calculatedAt,
  pendingApprovalIds: [] as string[],
});

/** 31 Dec 2026 01:00 in Karachi (UTC+5). */
const AFTER_MONTH_END = new Date('2026-12-30T20:00:00Z');

function db(input: {
  adjustmentIds?: string[];
  pending?: string[];
  structures?: number;
  overtime?: number;
}): Db {
  return {
    payrollLine: {
      findMany: jest.fn().mockResolvedValue([
        {
          staffId: 'staff-1',
          detail: {
            adjustments: (input.adjustmentIds ?? []).map((id) => ({
              id,
              kind: 'BONUS',
              amountMinor: 100,
              reason: 'x',
            })),
          },
        },
      ]),
    },
    payrollAdjustment: {
      findMany: jest
        .fn()
        .mockResolvedValue((input.pending ?? []).map((id) => ({ id }))),
    },
    salaryStructure: {
      count: jest.fn().mockResolvedValue(input.structures ?? 0),
    },
    payrollOvertime: {
      count: jest.fn().mockResolvedValue(input.overtime ?? 0),
    },
  } as unknown as Db;
}

describe('payroll run staleness (audit F-02/F-03)', () => {
  it('refuses lines calculated before the last day of the month', () => {
    expect(() =>
      assertCalculatedAfterMonthEnd(run(new Date('2026-12-08T06:00:00Z'))),
    ).toThrow(
      /Recalculate first: payroll for December 2026 was calculated on 2026-12-08/,
    );
    expect(() => assertCalculatedAfterMonthEnd(run(null))).toThrow(
      /not calculated/,
    );
    // 30 Dec 23:00 UTC is already 31 Dec in school time.
    expect(() =>
      assertCalculatedAfterMonthEnd(run(new Date('2026-12-30T19:30:00Z'))),
    ).not.toThrow();
    expect(() =>
      assertCalculatedAfterMonthEnd(run(new Date('2026-12-30T18:00:00Z'))),
    ).toThrow(/2026-12-30/);
  });

  it('finds adjustments, structures and overtime changed after calculation', async () => {
    await expect(
      staleInputs(
        db({ adjustmentIds: ['a1'], pending: ['a1'] }),
        run(AFTER_MONTH_END),
      ),
    ).resolves.toEqual([]);
    await expect(
      staleInputs(
        db({
          adjustmentIds: ['a1'],
          pending: ['a1', 'a2'],
          structures: 1,
          overtime: 2,
        }),
        run(AFTER_MONTH_END),
      ),
    ).resolves.toEqual([
      '1 adjustment(s) are not in the lines',
      'a salary structure changed after calculation',
      'overtime was approved or rejected after calculation',
    ]);
  });

  it('blocks review/approval of a run with a missing adjustment', async () => {
    await expect(
      assertRunFresh(db({ pending: ['late'] }), run(AFTER_MONTH_END)),
    ).rejects.toThrow(
      'Recalculate first: 1 adjustment(s) are not in the lines',
    );
    await expect(
      assertRunFresh(db({}), run(AFTER_MONTH_END)),
    ).resolves.toBeUndefined();
  });

  it('resets calculated/reviewed runs to DRAFT and audits it', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      payrollRun: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'run-1',
            month: '2026-12',
            status: 'REVIEWED',
            schoolId: 's',
            branchId: 'b',
          },
        ]),
        updateMany,
      },
    } as unknown as Db;
    const stage = jest.fn();
    const audit = { stage } as unknown as AuditService;
    await expect(
      markRunsStale(tx, audit, 'b', '2026-12', 'Adjustment added'),
    ).resolves.toEqual(['2026-12']);
    const [reset] = updateMany.mock.calls[0] as [
      { data: Record<string, unknown> },
    ];
    expect(reset.data).toMatchObject({ status: 'DRAFT', reviewedById: null });
    expect(stage).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'payroll.run_invalidated' }),
    );
  });

  it('refuses input changes while the month is approved or in approval', async () => {
    const withRuns = (runs: object[], pendingApprovals = 0) =>
      ({
        payrollRun: { findMany: jest.fn().mockResolvedValue(runs) },
        approvalRequest: {
          count: jest.fn().mockResolvedValue(pendingApprovals),
        },
      }) as unknown as Db;
    await expect(
      assertMonthOpen(
        withRuns([
          {
            month: '2026-12',
            status: 'APPROVED',
            pendingApprovalIds: [],
            approvalId: null,
          },
        ]),
        'b',
        '2026-12',
      ),
    ).rejects.toThrow('Payroll for 2026-12 is already approved');
    await expect(
      assertMonthOpen(
        withRuns([
          {
            month: '2026-12',
            status: 'REVIEWED',
            pendingApprovalIds: ['x'],
            approvalId: null,
          },
        ]),
        'b',
        '2026-12',
      ),
    ).rejects.toThrow('Payroll for 2026-12 is awaiting approval');
    // A structure change from an earlier month leaves approved months frozen.
    await expect(
      assertMonthOpen(
        withRuns([
          {
            month: '2026-11',
            status: 'PAID',
            pendingApprovalIds: [],
            approvalId: null,
          },
        ]),
        'b',
        { gte: '2026-11' },
      ),
    ).resolves.toBeUndefined();
    await expect(
      assertMonthOpen(
        withRuns([
          {
            month: '2026-12',
            status: 'CALCULATED',
            pendingApprovalIds: [],
            approvalId: null,
          },
        ]),
        'b',
        '2026-12',
      ),
    ).resolves.toBeUndefined();
  });
});
