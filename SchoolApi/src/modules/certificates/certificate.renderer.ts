import { Injectable, OnModuleInit } from '@nestjs/common';
import { toBuffer as qrToBuffer } from 'qrcode';
import { API_PREFIX } from '../../bootstrap/configure-app';
import { AppConfigService } from '../../config/app-config.service';
import { publicWebUrl } from '../../config/public-web-url';
import { PrismaService } from '../../core/prisma/prisma.service';
import {
  DocumentRendererRegistry,
  type DocumentRenderer,
  type RenderedDocument,
} from '../generated-docs/document-renderer';
import { PdfBuilder } from '../generated-docs/pdf-builder';
import { fullName } from '../students/student.mapper';
import { CertificateContentLoader } from './certificate-content.loader';
import {
  CERTIFICATE_TITLES,
  certificateBody,
  certificateDate,
  certificateVerifyUrl,
} from './certificate-text';

/**
 * The "Leaving date" row: only on a school leaving certificate, or when a date
 * is known. A current student's character/achievement certificate has none.
 */
export function leavingDateField(
  type: string,
  leavingDate: string | null,
): [string, string][] {
  if (type !== 'SCHOOL_LEAVING' && !leavingDate) return [];
  return [['Leaving date', leavingDate ?? '-']];
}

/** CERTIFICATE PDFs: body text, serial, QR to the public verification page. */
@Injectable()
export class CertificateRenderer implements DocumentRenderer, OnModuleInit {
  readonly kind = 'CERTIFICATE' as const;

  constructor(
    private readonly registry: DocumentRendererRegistry,
    private readonly prisma: PrismaService,
    private readonly loader: CertificateContentLoader,
    private readonly config: AppConfigService,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  async render(entityId: string): Promise<RenderedDocument> {
    const cert = await this.prisma.certificate.findUniqueOrThrow({
      where: { id: entityId },
      include: { student: true },
    });
    if (!cert.serialNo || !cert.issuedOn) {
      throw new Error('Certificate is not issued');
    }
    const loaded = await this.loader.load(cert);
    const duplicate = cert.duplicateOfId !== null;
    const verifyUrl = certificateVerifyUrl(
      cert.serialNo,
      publicWebUrl(this.config),
      this.config.get('APP_URL'),
      API_PREFIX,
    );
    const qr = await qrToBuffer(verifyUrl, { margin: 0, width: 200 });

    const pdf = new PdfBuilder().header(
      loaded.schoolName,
      loaded.branchLine,
      CERTIFICATE_TITLES[cert.type],
    );
    if (duplicate) pdf.watermark('DUPLICATE');
    pdf.fields([
      ['Serial No', cert.serialNo],
      ['Issue date', certificateDate(cert.issuedOn)],
      ['Student', fullName(cert.student)],
      ['Admission No', cert.student.admissionNo],
      ['Class', loaded.content.className ?? '-'],
      ['Guardian', loaded.content.guardianName ?? '-'],
      ['Admission date', loaded.content.admissionDate],
      ...leavingDateField(cert.type, loaded.content.leavingDate),
    ]);
    pdf.doc.moveDown(1);
    for (const line of certificateBody(loaded.content)) {
      pdf.paragraph(line, { align: 'justify', size: 11 });
    }
    if (duplicate) {
      pdf.paragraph(
        `DUPLICATE copy issued on ${certificateDate(cert.issuedOn)}${cert.reissueReason ? ` (${cert.reissueReason})` : ''}. The original serial number remains valid.`,
        { size: 9 },
      );
    }
    pdf.doc.moveDown(3);
    pdf.paragraph('______________________\nPrincipal', { size: 10 });
    pdf.qr(qr, `Verify: ${cert.serialNo}`);
    pdf.footer(`${cert.serialNo} · verify at ${verifyUrl}`);
    return {
      buffer: await pdf.toBuffer(),
      fileName: `certificate-${cert.serialNo}${duplicate ? '-duplicate' : ''}.pdf`,
    };
  }
}
