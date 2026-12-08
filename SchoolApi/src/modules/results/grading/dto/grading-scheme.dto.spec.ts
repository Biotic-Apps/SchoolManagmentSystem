import { plainToInstance } from 'class-transformer';
import { validateSync, type ValidationError } from 'class-validator';
import { CreateReportCardTemplateDto } from '../../report-cards/dto/template-input.dto';
import { GenerateExamPaperDto } from '../../../question-bank/dto/exam-paper.dto';
import { CreateGradingSchemeDto } from './grading-scheme.dto';

const ID = '01a250cf-2604-77bc-ae26-d8911dc6eb94';

/** Property paths of every failed constraint, nested included. */
function paths(errors: ValidationError[], prefix = ''): string[] {
  return errors.flatMap((e) => {
    const path = prefix ? `${prefix}.${e.property}` : e.property;
    return e.children?.length ? paths(e.children, path) : [path];
  });
}

const failed = (cls: new () => object, body: object) =>
  paths(validateSync(plainToInstance(cls, body)));

describe('whitespace-only names (trimmed before validation)', () => {
  it('grading scheme: blank name and blank grade letter', () => {
    expect(
      failed(CreateGradingSchemeDto, {
        schoolId: ID,
        sessionId: ID,
        name: '  ',
        passPercent: 40,
        bands: [{ grade: ' ', minPercent: 0, maxPercent: 100 }],
      }),
    ).toEqual(['name', 'bands.0.grade']);
  });

  it('report card template: blank name', () => {
    expect(failed(CreateReportCardTemplateDto, { name: '   ' })).toEqual([
      'name',
    ]);
  });

  it('exam paper: blank title', () => {
    expect(
      failed(GenerateExamPaperDto, {
        schoolId: ID,
        subjectId: ID,
        classId: ID,
        title: '   ',
        totalMarks: 10,
        duration: 30,
        sections: [
          {
            title: 'A',
            questionCount: 5,
            type: 'MCQ',
            difficulty: 'EASY',
            marksPerQuestion: 2,
          },
        ],
      }),
    ).toEqual(['title']);
  });
});
