import { minorToMajor } from './cell-format';
import { csvCell, csvField, renderCsv } from './csv';

const BOM = String.fromCharCode(0xfeff);

describe('csv rendering', () => {
  it('quotes fields with commas, quotes and line breaks', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('line\nbreak')).toBe('"line\nbreak"');
    expect(csvField('cr\rhere')).toBe('"cr\rhere"');
  });

  it('writes a BOM, header, CRLF rows and money in major units', () => {
    const csv = renderCsv({
      title: 'T',
      columns: [
        { key: 'name', header: 'Name' },
        { key: 'amount', header: 'Amount', kind: 'money' },
        { key: 'rate', header: 'Rate %', kind: 'percent' },
      ],
      rows: [
        { name: 'Khan, Ali', amount: 123456n, rate: 87.5 },
        { name: 'Sara', amount: -5n, rate: null },
      ],
    }).toString('utf8');
    expect(csv).toBe(
      BOM + 'Name,Amount,Rate %\r\n"Khan, Ali",1234.56,87.5\r\nSara,-0.05,\r\n',
    );
  });

  it('neutralises formula-like text cells but keeps numbers numeric (audit S7)', () => {
    const text = { key: 'name', header: 'Name' };
    expect(csvCell(text, '=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell(text, '+92300')).toBe("'+92300");
    expect(csvCell(text, '-cmd')).toBe("'-cmd");
    expect(csvCell(text, '@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell(text, '\tx')).toBe("'\tx");
    expect(csvCell(text, '\rx')).toBe(`"'\rx"`);
    expect(csvCell(text, 'Ali')).toBe('Ali');
    expect(csvCell(text, -5)).toBe('-5');
    expect(csvCell({ ...text, kind: 'money' }, -5n)).toBe('-0.05');
    expect(csvCell({ ...text, kind: 'int' }, '-3')).toBe('-3');
  });

  it('converts minor units exactly', () => {
    expect(minorToMajor(0n)).toBe('0.00');
    expect(minorToMajor(9007199254740993n)).toBe('90071992547409.93');
  });
});
