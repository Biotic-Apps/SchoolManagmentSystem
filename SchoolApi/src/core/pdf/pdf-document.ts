import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import {
  hasArabicScript,
  paragraphLevels,
  visualRuns,
  type VisualRun,
} from './arabic-script';

/** Noto Naskh Arabic (SIL OFL 1.1), see assets/fonts/OFL.txt. */
const FONT_DIR = join(__dirname, '..', '..', '..', 'assets', 'fonts');
const ARABIC_REGULAR = 'NotoNaskhArabic';
const ARABIC_BOLD = 'NotoNaskhArabic-Bold';

let fontFiles: { regular: Buffer; bold: Buffer } | null = null;
function arabicFonts(): { regular: Buffer; bold: Buffer } {
  fontFiles ??= {
    regular: readFileSync(join(FONT_DIR, 'NotoNaskhArabic-Regular.ttf')),
    bold: readFileSync(join(FONT_DIR, 'NotoNaskhArabic-Bold.ttf')),
  };
  return fontFiles;
}

/**
 * A PDFKit document that prints Urdu. Every PDF of the app is created here.
 */
export function createPdfDocument(
  options?: PDFKit.PDFDocumentOptions,
): PDFKit.PDFDocument {
  const doc = new PDFDocument(options);
  enableArabicScript(doc);
  return doc;
}

/** PDFKit internals read here (not in its typings). */
interface PdfKitFont {
  name: string;
  ascender: number;
}
interface PdfKitInternals {
  _font: PdfKitFont;
  _fontSize: number;
  _lineGap?: number;
}

type TextFn = (
  text: unknown,
  x?: unknown,
  y?: unknown,
  options?: PDFKit.Mixins.TextOptions,
) => PDFKit.PDFDocument;

/**
 * The standard PDF fonts (Helvetica) only cover Western text, so Urdu came
 * out as garbage and pushed the next table cell out of place. Text with
 * Arabic-script letters is drawn here instead: split into runs, the Urdu runs
 * in Noto Naskh Arabic (shaped by fontkit), all runs in bidi order. Text
 * without such letters goes through PDFKit untouched.
 */
export function enableArabicScript(doc: PDFKit.PDFDocument): void {
  const fonts = arabicFonts();
  doc.registerFont(ARABIC_REGULAR, fonts.regular);
  doc.registerFont(ARABIC_BOLD, fonts.bold);

  const internals = doc as unknown as PdfKitInternals;
  const original = doc.text.bind(doc) as TextFn;
  let drawing = false;

  const patched: TextFn = (text, x, y, options) => {
    // PDFKit prints strings and numbers; anything else goes through untouched.
    const str =
      typeof text === 'string' || typeof text === 'number' ? String(text) : '';
    let opts = options ?? {};
    if (x != null && typeof x === 'object') {
      opts = x;
      x = undefined;
      y = undefined;
    }
    if (drawing || !hasArabicScript(str) || opts.continued) {
      return original(text, x, y, options);
    }
    if (typeof x === 'number') doc.x = x;
    if (typeof y === 'number') doc.y = y;
    drawing = true;
    try {
      drawMixedText(doc, internals, original, str, opts);
    } finally {
      drawing = false;
    }
    return doc;
  };
  (doc as unknown as { text: TextFn }).text = patched;
}

function drawMixedText(
  doc: PDFKit.PDFDocument,
  internals: PdfKitInternals,
  original: TextFn,
  str: string,
  opts: PDFKit.Mixins.TextOptions,
): void {
  const primary = internals._font;
  const size = internals._fontSize;
  const arabicFont = /bold|black|heavy/i.test(primary.name)
    ? ARABIC_BOLD
    : ARABIC_REGULAR;
  const startX = doc.x;
  let lineTop = doc.y;
  const lineBreak = opts.lineBreak !== false;
  const width =
    opts.width ??
    (lineBreak ? doc.page.width - startX - doc.page.margins.right : undefined);
  const lineHeight =
    doc.currentLineHeight(true) + (opts.lineGap ?? internals._lineGap ?? 0);
  const maxLines =
    opts.height != null
      ? Math.max(1, Math.floor(opts.height / lineHeight))
      : Infinity;
  const ellipsis =
    typeof opts.ellipsis === 'string' ? opts.ellipsis : opts.ellipsis && '…';

  const useFont = (arabic: boolean) => {
    if (arabic) doc.font(arabicFont);
    else internals._font = primary;
  };
  const runWidth = (run: VisualRun) => {
    useFont(run.arabic);
    const w = doc.widthOfString(run.text, run.arabic ? { features: [] } : {});
    useFont(false);
    return w;
  };
  const runsWidth = (runs: VisualRun[]) =>
    runs.reduce((sum, run) => sum + runWidth(run), 0);

  let drawnLines = 0;
  const paragraphs = str.split('\n');
  outer: for (const [p, paragraph] of paragraphs.entries()) {
    const levels = paragraphLevels(paragraph);
    const measure = (start: number, end: number) =>
      runsWidth(visualRuns(paragraph, levels, start, end));
    const lines =
      lineBreak && width != null
        ? wrapLines(paragraph, measure, width)
        : [[0, paragraph.length] as [number, number]];
    for (const [l, [start, lineEnd]] of lines.entries()) {
      let end = lineEnd;
      const lastAllowed = drawnLines === maxLines - 1;
      const cut =
        (lastAllowed && (l < lines.length - 1 || p < paragraphs.length - 1)) ||
        (width != null && measure(start, end) > width);
      let suffix: VisualRun | null = null;
      if (cut && ellipsis && width != null) {
        suffix = { text: ellipsis, arabic: false };
        const room = width - runWidth(suffix);
        while (end > start && measure(start, end) > room) end--;
      }
      const runs = visualRuns(paragraph, levels, start, end);
      if (suffix) {
        // The ellipsis goes where the reading stops: the left for Urdu.
        if ((levels.paragraphs[0]?.level ?? 0) % 2 === 1) runs.unshift(suffix);
        else runs.push(suffix);
      }
      if (
        lineBreak &&
        drawnLines > 0 &&
        lineTop + lineHeight > doc.page.maxY()
      ) {
        doc.addPage();
        lineTop = doc.y;
      }
      const total = runsWidth(runs);
      let x = startX;
      if (width != null) {
        if (opts.align === 'right') x += width - total;
        else if (opts.align === 'center') x += (width - total) / 2;
      }
      // Line the runs up on one baseline (the Arabic font is taller).
      const baseline = lineTop + (primary.ascender / 1000) * size;
      for (const run of runs) {
        const w = runWidth(run);
        useFont(run.arabic);
        original(run.text, x, baseline, {
          lineBreak: false,
          baseline: 'alphabetic',
          ...(run.arabic ? { features: [] } : {}),
        });
        useFont(false);
        x += w;
      }
      drawnLines++;
      lineTop += lineHeight;
      if (drawnLines >= maxLines) break outer;
    }
  }

  doc.x = startX;
  doc.y = width != null ? lineTop : lineTop - lineHeight * drawnLines;
}

/** Greedy word wrap of a paragraph into [start, end) ranges. */
export function wrapLines(
  paragraph: string,
  measure: (start: number, end: number) => number,
  width: number,
): [number, number][] {
  const lines: [number, number][] = [];
  let start = 0;
  while (start < paragraph.length) {
    let end = start;
    let lastFit = -1;
    // Word ends: positions just before a space, or the paragraph end.
    while (end < paragraph.length) {
      let next = paragraph.indexOf(' ', end + 1);
      if (next === -1) next = paragraph.length;
      if (measure(start, next) > width && lastFit !== -1) break;
      lastFit = next;
      end = next;
      if (measure(start, next) > width) break;
    }
    const stop = lastFit === -1 ? paragraph.length : lastFit;
    lines.push([start, stop]);
    start = stop;
    while (start < paragraph.length && paragraph[start] === ' ') start++;
  }
  if (lines.length === 0) lines.push([0, 0]);
  return lines;
}
