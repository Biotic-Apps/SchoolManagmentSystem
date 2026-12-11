import { hasArabicScript, paragraphLevels, visualRuns } from './arabic-script';

const runs = (text: string) =>
  visualRuns(text, paragraphLevels(text)).map(
    (r) => `${r.arabic ? 'AR' : 'LA'}:${r.text}`,
  );

describe('arabic-script', () => {
  it('detects Urdu letters only', () => {
    expect(hasArabicScript('Ali Khan')).toBe(false);
    expect(hasArabicScript('محمد علی')).toBe(true);
    expect(hasArabicScript('QA Cert اردو قلم')).toBe(true);
  });

  it('keeps an Urdu phrase as one logical run for the shaper', () => {
    expect(runs('محمد علی')).toEqual(['AR:محمد علی']);
  });

  it('orders Latin and Urdu runs in an English sentence', () => {
    expect(runs('QA Cert اردو قلم, "Urdu" pen')).toEqual([
      'LA:QA Cert ',
      'AR:اردو قلم',
      'LA:, "Urdu" pen',
    ]);
  });

  it('puts the English word on the left of an Urdu sentence', () => {
    expect(runs('محمد علی Khan')).toEqual(['LA:Khan', 'AR:محمد علی ']);
  });

  it('keeps numbers in reading order inside Urdu text', () => {
    // Visual left to right: "(2026)", then "کلاس".
    expect(runs('کلاس (2026)')).toEqual([
      'LA:(',
      'LA:2026',
      'LA:)',
      'AR:کلاس ',
    ]);
  });

  it('hands Urdu digits to the shaper reversed (it lays them out RTL)', () => {
    expect(runs('کلاس ۱۲')).toEqual(['AR:۲۱', 'AR:کلاس ']);
  });

  it('mirrors brackets inside right-to-left text', () => {
    // Logical "(" ... ")" read right to left: drawn as "(" on the left.
    expect(runs('عائشہ (بیٹی)')).toEqual([
      'LA:(',
      'AR:بیٹی',
      'LA:)',
      'AR:عائشہ ',
    ]);
  });

  it('reorders only the requested line range', () => {
    const text = 'Ali محمد علی Khan';
    const levels = paragraphLevels(text);
    expect(visualRuns(text, levels, 4, 12).map((r) => r.text)).toEqual([
      'محمد علی',
    ]);
  });
});
