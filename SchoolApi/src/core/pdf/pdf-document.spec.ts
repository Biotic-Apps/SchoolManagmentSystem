import { createPdfDocument, wrapLines } from './pdf-document';

function render(draw: (doc: PDFKit.PDFDocument) => void): Promise<string> {
  const doc = createPdfDocument({ size: 'A4', margin: 40, compress: false });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<string>((resolve) =>
    doc.on('end', () => resolve(Buffer.concat(chunks).toString('latin1'))),
  );
  draw(doc);
  doc.end();
  return done;
}

describe('createPdfDocument', () => {
  it('embeds the Urdu font only when Urdu text is printed', async () => {
    const latin = await render((doc) => doc.text('Ali Khan'));
    expect(latin).not.toContain('NotoNaskhArabic');

    const urdu = await render((doc) =>
      doc.font('Helvetica-Bold').text('محمد علی', 40, 40),
    );
    expect(urdu).toContain('NotoNaskhArabic-Bold');
  });

  it('moves the cursor like PDFKit does', async () => {
    let plain = 0;
    let mixed = 0;
    let x = 0;
    await render((doc) => {
      doc.fontSize(10).text('Ali Khan', 40, 100, { width: 200 });
      plain = doc.y - 100;
      doc.text('محمد علی Khan', 40, 200, { width: 200 });
      mixed = doc.y - 200;
      x = doc.x;
      // Without a width and no line break the cursor stays on the line.
      doc.text('محمد', 40, 300, { lineBreak: false });
    });
    expect(mixed).toBeCloseTo(plain, 5);
    expect(x).toBe(40);
  });

  it('wraps long mixed text onto several lines and keeps `height`', async () => {
    const text =
      'یہ تصدیق کی جاتی ہے کہ محمد علی ولد Ali Khan اس اسکول کا طالب علم ہے';
    let lines = 0;
    let clipped = 0;
    await render((doc) => {
      doc.fontSize(10);
      const lh = doc.currentLineHeight(true);
      doc.text(text, 40, 100, { width: 120 });
      lines = Math.round((doc.y - 100) / lh);
      doc.text(text, 40, 400, { width: 120, height: lh * 2, ellipsis: true });
      clipped = Math.round((doc.y - 400) / lh);
    });
    expect(lines).toBeGreaterThan(2);
    expect(clipped).toBe(2);
  });
});

describe('wrapLines', () => {
  // Every character is 1 unit wide.
  const measure = (text: string) => (s: number, e: number) =>
    text.slice(s, e).length;

  it('breaks at spaces', () => {
    const text = 'aaa bbb ccc';
    expect(wrapLines(text, measure(text), 7)).toEqual([
      [0, 7],
      [8, 11],
    ]);
  });

  it('keeps an over-long word on its own line', () => {
    const text = 'aaaaaaaaaa bb';
    expect(wrapLines(text, measure(text), 5)).toEqual([
      [0, 10],
      [11, 13],
    ]);
  });

  it('returns one empty line for an empty paragraph', () => {
    expect(wrapLines('', measure(''), 5)).toEqual([[0, 0]]);
  });
});
