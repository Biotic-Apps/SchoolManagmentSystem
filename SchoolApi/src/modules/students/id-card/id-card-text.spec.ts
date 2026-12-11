import { fitLine, type MeasureText } from './id-card-text';

// Every character is half the font size wide.
const measure: MeasureText = (text, size) => text.length * size * 0.5;

describe('fitLine', () => {
  it('keeps the largest size that fits', () => {
    expect(fitLine(measure, 'Ali Khan', 100, 10, 7)).toEqual({
      text: 'Ali Khan',
      size: 10,
    });
  });

  it('shrinks a long name instead of wrapping it', () => {
    // 22 characters: 10pt is 110 wide, 9pt is 99.
    const line = fitLine(measure, 'QA Cert Student Edited', 100, 10, 7);
    expect(line).toEqual({ text: 'QA Cert Student Edited', size: 9 });
  });

  it('cuts with an ellipsis when even the smallest size is too wide', () => {
    const line = fitLine(
      measure,
      'Muhammad Abdul Rehman Siddiqui Qureshi',
      70,
      10,
      7,
    );
    expect(line.size).toBe(7);
    expect(line.text.endsWith('...')).toBe(true);
    expect(measure(line.text, line.size)).toBeLessThanOrEqual(70);
  });
});
