import bidiFactory, { type EmbeddingLevels } from 'bidi-js';

/**
 * Arabic-script ranges (Urdu uses the Arabic block plus a few letters from the
 * supplement and the presentation forms).
 */
const ARABIC_SCRIPT = new RegExp(
  '[\u0600-\u06FF\u0750-\u077F\u0870-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]',
);

const bidi = bidiFactory();

export function hasArabicScript(text: string): boolean {
  return ARABIC_SCRIPT.test(text);
}

/** A piece of one line, in left-to-right drawing order. */
export interface VisualRun {
  /**
   * Text to hand to the font engine. An Arabic run stays in logical order:
   * the shaper joins the letters and lays the glyphs out right to left
   * itself. Any other run is already in drawing order.
   */
  text: string;
  /** Draw with the Arabic-script font. */
  arabic: boolean;
}

/** Bidi levels of one paragraph (no line breaks inside). */
export function paragraphLevels(paragraph: string): EmbeddingLevels {
  return bidi.getEmbeddingLevels(paragraph, 'auto');
}

/**
 * Splits `paragraph[start, end)` into runs of one direction and one font, and
 * orders them for drawing left to right (Unicode bidi rules L1-L4).
 */
export function visualRuns(
  paragraph: string,
  levels: EmbeddingLevels,
  start = 0,
  end = paragraph.length,
): VisualRun[] {
  const baseLevel = levels.paragraphs[0]?.level ?? 0;
  const mirrored = bidi.getMirroredCharactersMap(
    paragraph,
    levels.levels,
    start,
    end - 1,
  );

  // L1: whitespace at the end of the line takes the paragraph level.
  let trailing = end;
  while (trailing > start && /\s/.test(paragraph[trailing - 1])) trailing--;
  const levelAt = (i: number) => (i >= trailing ? baseLevel : levels.levels[i]);

  interface LogicalRun {
    chars: string[];
    level: number;
    arabic: boolean;
  }
  const runs: LogicalRun[] = [];
  for (let i = start; i < end; i++) {
    const ch = mirrored.get(i) ?? paragraph[i];
    const level = levelAt(i);
    // Spaces inside right-to-left text stay with the Arabic font so a whole
    // phrase is shaped and ordered as one run.
    const arabic = ARABIC_SCRIPT.test(ch) || (level % 2 === 1 && /\s/.test(ch));
    const last = runs[runs.length - 1];
    if (last && last.level === level && last.arabic === arabic) {
      last.chars.push(ch);
    } else {
      runs.push({ chars: [ch], level, arabic });
    }
  }
  if (runs.length === 0) return [];

  // L2: from the highest level down to the lowest odd one, reverse every
  // sequence of runs at that level or above.
  const highest = Math.max(...runs.map((r) => r.level));
  const lowestOdd = Math.min(
    ...runs.map((r) => (r.level % 2 === 1 ? r.level : r.level + 1)),
  );
  for (let level = highest; level >= lowestOdd; level--) {
    let i = 0;
    while (i < runs.length) {
      if (runs[i].level < level) {
        i++;
        continue;
      }
      let j = i;
      while (j < runs.length && runs[j].level >= level) j++;
      runs.splice(i, j - i, ...runs.slice(i, j).reverse());
      i = j;
    }
  }

  return runs.map((run) => {
    const rtl = run.level % 2 === 1;
    // The shaper lays every Arabic-script run out right to left. That is
    // right for letters; Urdu digits (a left-to-right run) are handed over
    // reversed so they come out in reading order. Anything else right to left
    // (punctuation between Urdu words) is reversed here.
    const reverse = run.arabic ? !rtl : rtl;
    const chars = reverse ? [...run.chars].reverse() : run.chars;
    return { text: chars.join(''), arabic: run.arabic };
  });
}
