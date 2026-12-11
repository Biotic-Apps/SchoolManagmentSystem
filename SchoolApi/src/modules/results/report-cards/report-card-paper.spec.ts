import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { TemplateLayoutDto } from './dto/template-input.dto';
import { pdfPageSize } from './report-card-paper';

const errors = (body: object) =>
  validateSync(plainToInstance(TemplateLayoutDto, body)).map((e) => ({
    property: e.property,
    messages: Object.values(e.constraints ?? {}),
  }));

describe('report-card paper size', () => {
  it('accepts the sizes the PDF prints', () => {
    for (const paperSize of ['A4', 'Letter', 'Legal'])
      expect(errors({ orientation: 'portrait', paperSize })).toEqual([]);
    expect(errors({})).toEqual([]);
  });

  it('refuses made-up sizes and orientations with a clear message (live QA: "A9" was saved)', () => {
    expect(errors({ paperSize: 'A9' })).toEqual([
      {
        property: 'paperSize',
        messages: ['Paper size must be one of: A4, Letter, Legal'],
      },
    ]);
    expect(errors({ orientation: 'sideways' })[0].property).toBe('orientation');
  });

  it('maps template sizes to PDF pages, and prints old invalid values on A4', () => {
    expect(pdfPageSize('A4')).toBe('A4');
    expect(pdfPageSize('Letter')).toBe('LETTER');
    expect(pdfPageSize('Legal')).toBe('LEGAL');
    expect(pdfPageSize('A9')).toBe('A4');
    expect(pdfPageSize(undefined)).toBe('A4');
  });
});
