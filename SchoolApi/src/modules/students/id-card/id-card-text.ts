/** Width of `text` at a font size, in points (PDFKit `widthOfString`). */
export type MeasureText = (text: string, size: number) => number;

export interface FittedLine {
  text: string;
  size: number;
}

const ELLIPSIS = '...';
const STEP = 0.5;

/**
 * One line that fits `width`: the largest size from `maxSize` down to
 * `minSize`, then cut with an ellipsis. Live QA: PDFKit's own ellipsis needs
 * a height, so a long name wrapped onto the "Class" label instead.
 */
export function fitLine(
  measure: MeasureText,
  text: string,
  width: number,
  maxSize: number,
  minSize: number,
): FittedLine {
  const value = text.trim();
  for (let size = maxSize; size >= minSize; size -= STEP) {
    if (measure(value, size) <= width) return { text: value, size };
  }
  let cut = value;
  while (cut.length > 1 && measure(`${cut}${ELLIPSIS}`, minSize) > width)
    cut = cut.slice(0, -1);
  return { text: `${cut.trimEnd()}${ELLIPSIS}`, size: minSize };
}
