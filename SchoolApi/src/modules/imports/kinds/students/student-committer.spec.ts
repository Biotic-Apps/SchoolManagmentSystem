import type { SequenceService } from '../../../../core/sequences/sequence.service';
import type { EnrollmentWriter } from '../../../students/enrollment/enrollment-writer';
import type { Db, ImportTarget } from '../kind-handler';
import type { GuardianLinker } from '../shared/guardian-linker';
import { StudentCommitter } from './student-committer';
import type { StudentContext, StudentImportRow } from './student-validator';

const target: ImportTarget = {
  importId: 'imp',
  schoolId: 's1',
  schoolCode: 'FLS',
  branchId: 'b1',
  sessionId: 'sess',
  actorId: 'u1',
};

const row = (n: number, data: Partial<StudentImportRow>) => ({
  row: n,
  errors: [],
  data: {
    name: `Student ${n}`,
    dob: '2019-01-01',
    gender: 'M',
    sectionId: 'sec',
    admissionDate: '2026-04-01',
    ...data,
  } as StudentImportRow,
});

describe('StudentCommitter admission numbers (audit #12)', () => {
  it('takes generated numbers only after every student is written', async () => {
    const calls: string[] = [];
    let created = 0;
    const tx = {
      student: {
        create: jest.fn(({ data }: { data: { admissionNo: string } }) => {
          calls.push(
            `create ${data.admissionNo.startsWith('~import-') ? 'temp' : data.admissionNo}`,
          );
          return Promise.resolve({ id: `st${++created}` });
        }),
        update: jest.fn(
          ({
            where,
            data,
          }: {
            where: { id: string };
            data: { admissionNo: string };
          }) => {
            calls.push(`number ${where.id} ${data.admissionNo}`);
            return Promise.resolve({});
          },
        ),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    let seq = 0;
    const sequences = {
      next: jest.fn(() => {
        calls.push('lock sequence');
        return Promise.resolve(++seq);
      }),
    } as unknown as SequenceService;
    const enrollments = {
      enroll: jest.fn().mockResolvedValue({ id: 'en' }),
    } as unknown as EnrollmentWriter;
    const committer = new StudentCommitter(
      sequences,
      enrollments,
      {} as GuardianLinker,
    );
    await committer.commit(
      tx as unknown as Db,
      target,
      [row(2, {}), row(3, { admissionNo: 'OLD-7' }), row(4, {})],
      { today: '2026-12-09' } as StudentContext,
    );
    expect(calls).toEqual([
      'create temp',
      'create OLD-7',
      'create temp',
      'lock sequence',
      'number st1 FLS-2026-0001',
      'lock sequence',
      'number st3 FLS-2026-0002',
    ]);
  });
});
