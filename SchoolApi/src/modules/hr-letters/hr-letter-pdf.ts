import { PdfBuilder } from '../generated-docs/pdf-builder';

export interface HrLetterPdfInput {
  schoolName: string;
  branchLine: string;
  /** Template title, e.g. "Experience Letter". */
  title: string;
  subject: string;
  body: string;
  issueDate: string;
  staffName: string;
  designation: string;
  employeeNo: string;
}

/** A4 letter: school header, reference fields, subject, body and signature lines. */
export function renderHrLetterPdf(input: HrLetterPdfInput): Promise<Buffer> {
  const pdf = new PdfBuilder().header(
    input.schoolName,
    input.branchLine,
    input.title,
  );
  pdf.fields([
    ['Date', input.issueDate],
    ['Staff member', input.staffName],
    ['Designation', input.designation],
    ['Employee No', input.employeeNo],
  ]);
  pdf.heading(`Subject: ${input.subject}`);
  for (const paragraph of input.body.split(/\n\s*\n/)) {
    const text = paragraph.trim();
    if (text) pdf.paragraph(text, { align: 'justify', size: 10.5 });
  }
  const { doc } = pdf;
  if (doc.y > doc.page.height - 160) doc.addPage();
  doc.moveDown(3);
  pdf.paragraph('______________________________\nAuthorised signature', {
    size: 9,
  });
  pdf.footer(`${input.schoolName} · Issued on ${input.issueDate}`);
  return pdf.toBuffer();
}
