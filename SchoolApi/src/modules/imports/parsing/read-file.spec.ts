import ExcelJS from 'exceljs';
import {
  assertXlsxBounds,
  checkImportFile,
  MAX_XLSX_ENTRIES,
  readGrid,
} from './read-file';

async function workbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Students');
  sheet.addRow(['Name', 'Class']);
  sheet.addRow(['Ali', 'One']);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Offset of the central directory from the end-of-central-directory record. */
function centralDirectory(buffer: Buffer): { eocd: number; dir: number } {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  return { eocd, dir: buffer.readUInt32LE(eocd + 16) };
}

describe('xlsx zip-bomb guard (audit S17)', () => {
  it('accepts and reads an ordinary workbook', async () => {
    const buffer = await workbook();
    expect(() => assertXlsxBounds(buffer)).not.toThrow();
    expect(
      checkImportFile({
        originalname: 'students.xlsx',
        size: buffer.length,
        buffer,
      }),
    ).toBe('xlsx');
    await expect(readGrid(buffer, 'xlsx')).resolves.toEqual([
      ['Name', 'Class'],
      ['Ali', 'One'],
    ]);
  });

  it('refuses a declared uncompressed size over the cap before inflating', async () => {
    const buffer = await workbook();
    const { dir } = centralDirectory(buffer);
    buffer.writeUInt32LE(0x7fffffff, dir + 24);
    expect(() => assertXlsxBounds(buffer)).toThrow('too large when unpacked');
    await expect(readGrid(buffer, 'xlsx')).rejects.toThrow(
      'too large when unpacked',
    );
  });

  it('refuses too many entries', async () => {
    const buffer = await workbook();
    const { eocd } = centralDirectory(buffer);
    buffer.writeUInt16LE(MAX_XLSX_ENTRIES + 1, eocd + 10);
    expect(() => assertXlsxBounds(buffer)).toThrow('too large when unpacked');
  });

  it('refuses a zip without a central directory', () => {
    const buffer = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.alloc(40),
    ]);
    expect(() => assertXlsxBounds(buffer)).toThrow(
      'The spreadsheet could not be read',
    );
  });
});
