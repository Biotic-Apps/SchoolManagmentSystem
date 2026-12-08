import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateExamDto, UpdateExamDto } from './exam.dto';

const ID = '01a250cf-2604-77bc-ae26-d8911dc6eb94';
const base = {
  branchId: ID,
  sessionId: ID,
  gradingSchemeId: ID,
  type: 'MIDTERM',
  classIds: [ID],
};

const nameErrors = (
  cls: typeof CreateExamDto | typeof UpdateExamDto,
  body: object,
) =>
  validateSync(plainToInstance(cls, body)).filter((e) => e.property === 'name');

describe('exam DTO name', () => {
  it('rejects a whitespace-only name on create and update', () => {
    expect(nameErrors(CreateExamDto, { ...base, name: '   ' })).toHaveLength(1);
    expect(nameErrors(UpdateExamDto, { name: '   ' })).toHaveLength(1);
  });

  it('trims a real name', () => {
    const dto = plainToInstance(CreateExamDto, {
      ...base,
      name: '  Mid term ',
    });
    expect(
      nameErrors(CreateExamDto, { ...base, name: '  Mid term ' }),
    ).toHaveLength(0);
    expect(dto.name).toBe('Mid term');
  });
});
