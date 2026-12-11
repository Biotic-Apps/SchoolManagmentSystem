import type { PdfPageSize } from '../../generated-docs/pdf-builder';

/** Paper sizes a report-card template may use (the PDF builder prints each of them). */
export const REPORT_CARD_PAPER_SIZES = ['A4', 'Letter', 'Legal'] as const;
export type ReportCardPaperSize = (typeof REPORT_CARD_PAPER_SIZES)[number];

export const REPORT_CARD_ORIENTATIONS = ['portrait', 'landscape'] as const;

const PDF_SIZE: Record<ReportCardPaperSize, PdfPageSize> = {
  A4: 'A4',
  Letter: 'LETTER',
  Legal: 'LEGAL',
};

/**
 * Page size for a template's stored layout. Templates saved before the size
 * was validated may hold anything (e.g. "A9"): those print on A4.
 */
export function pdfPageSize(paperSize: unknown): PdfPageSize {
  return (REPORT_CARD_PAPER_SIZES as readonly unknown[]).includes(paperSize)
    ? PDF_SIZE[paperSize as ReportCardPaperSize]
    : 'A4';
}
