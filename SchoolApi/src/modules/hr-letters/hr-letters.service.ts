import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import {
  forbiddenScope,
  invalid,
  notFound,
} from '../../core/common/errors/errors';
import { schoolDate } from '../../core/common/school-time';
import type { PageResult } from '../../core/common/pagination/page-result';
import {
  toPageResult,
  toSkipTake,
} from '../../core/common/pagination/paginate';
import type { AuthUser } from '../../core/common/types/auth-user';
import { StorageDriver } from '../../core/files/storage/storage-driver';
import { UrlSigner } from '../../core/files/url-signer';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import { designationLabel } from '../staff/designation-label';
import { StaffAccessService } from '../staff/staff-access.service';
import type {
  CreateHrLetterTemplateDto,
  HrLetterTemplateDto,
  HrLetterTemplateQueryDto,
  UpdateHrLetterTemplateDto,
} from './hr-letter-template.dto';
import type { GenerateHrLetterDto, HrLetterDto } from './hr-letter.dto';
import { renderHrLetterPdf } from './hr-letter-pdf';
import {
  fillPlaceholders,
  HR_LETTER_PLACEHOLDERS,
  letterDate,
  salaryText,
  unknownPlaceholders,
  type HrLetterValues,
} from './hr-letter-text';

const LETTER_INCLUDE = {
  staff: { select: { id: true, name: true, designation: true } },
} satisfies Prisma.HrLetterInclude;

@Injectable()
export class HrLettersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly staffAccess: StaffAccessService,
    private readonly signer: UrlSigner,
    private readonly audit: AuditService,
    private readonly storage: StorageDriver,
  ) {}

  // ── Template CRUD ──

  async createTemplate(
    user: AuthUser,
    scope: Scope,
    dto: CreateHrLetterTemplateDto,
  ): Promise<HrLetterTemplateDto> {
    await this.assertManageTemplates(scope, dto.schoolId);
    this.assertKnownPlaceholders(dto.bodyTemplate);
    const row = await this.prisma.hrLetterTemplate.create({
      data: {
        schoolId: dto.schoolId,
        type: dto.type,
        title: dto.title.trim(),
        bodyTemplate: dto.bodyTemplate.trim(),
        createdById: user.id,
      },
    });
    this.audit.stage({
      action: 'hr_letter_template.create',
      entityType: 'HrLetterTemplate',
      entityId: row.id,
      schoolId: row.schoolId,
      after: { type: row.type, title: row.title },
    });
    return this.mapTemplate(row);
  }

  async listTemplates(
    scope: Scope,
    query: HrLetterTemplateQueryDto,
  ): Promise<PageResult<HrLetterTemplateDto>> {
    scope.assertReadSchool(query.schoolId);
    const where: Prisma.HrLetterTemplateWhereInput = {
      schoolId: query.schoolId,
      type: query.type,
      status: query.status ?? 'ACTIVE',
    };
    const [rows, total] = await Promise.all([
      this.prisma.hrLetterTemplate.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...toSkipTake(query),
      }),
      this.prisma.hrLetterTemplate.count({ where }),
    ]);
    return toPageResult(
      rows.map((r) => this.mapTemplate(r)),
      total,
      query,
    );
  }

  async updateTemplate(
    user: AuthUser,
    scope: Scope,
    id: string,
    dto: UpdateHrLetterTemplateDto,
  ): Promise<HrLetterTemplateDto> {
    const existing = await this.prisma.hrLetterTemplate.findUnique({
      where: { id },
    });
    if (!existing) throw notFound('HR letter template');
    await this.assertManageTemplates(scope, existing.schoolId);
    if (dto.bodyTemplate !== undefined) {
      this.assertKnownPlaceholders(dto.bodyTemplate);
    }
    const row = await this.prisma.hrLetterTemplate.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        bodyTemplate: dto.bodyTemplate?.trim(),
        status: dto.status,
      },
    });
    this.audit.stage({
      action: 'hr_letter_template.update',
      entityType: 'HrLetterTemplate',
      entityId: row.id,
      schoolId: row.schoolId,
      after: { title: row.title, status: row.status },
    });
    return this.mapTemplate(row);
  }

  async deleteTemplate(
    user: AuthUser,
    scope: Scope,
    id: string,
  ): Promise<void> {
    const existing = await this.prisma.hrLetterTemplate.findUnique({
      where: { id },
    });
    if (!existing) throw notFound('HR letter template');
    await this.assertManageTemplates(scope, existing.schoolId);
    // Soft delete by archiving.
    await this.prisma.hrLetterTemplate.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
    this.audit.stage({
      action: 'hr_letter_template.archive',
      entityType: 'HrLetterTemplate',
      entityId: id,
      schoolId: existing.schoolId,
    });
  }

  // ── Letter generation ──

  async generateLetter(
    user: AuthUser,
    scope: Scope,
    staffId: string,
    dto: GenerateHrLetterDto,
  ): Promise<HrLetterDto> {
    const staff = await this.staffAccess.manage(scope, staffId);
    const template = await this.prisma.hrLetterTemplate.findUnique({
      where: { id: dto.templateId },
    });
    if (!template || template.schoolId !== staff.schoolId) {
      throw notFound('HR letter template');
    }
    if (template.status !== 'ACTIVE') {
      throw invalid('Template is archived');
    }

    // Gather placeholder values.
    const [school, branch, salaries] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({
        where: { id: staff.schoolId },
        select: { name: true },
      }),
      this.prisma.branch.findUniqueOrThrow({
        where: { id: staff.branchId },
        select: { name: true, address: true, phone: true },
      }),
      this.prisma.salaryStructure.findMany({
        where: { staffId },
        select: {
          effectiveFrom: true,
          createdAt: true,
          basicMinor: true,
          allowances: true,
        },
      }),
    ]);

    const today = schoolDate();
    const effectiveDate = dto.effectiveDate ?? today;
    const designation = designationLabel(staff.designation);
    const values: HrLetterValues = {
      staffName: staff.name,
      designation,
      employeeNo: staff.employeeNo ?? '',
      joiningDate: letterDate(staff.joinDate),
      salary: salaryText(salaries, effectiveDate.slice(0, 7)),
      schoolName: school.name,
      branchName: branch.name,
      today: letterDate(today),
      effectiveDate: letterDate(effectiveDate),
    };

    // A letter that states the salary must not print "salary: ." (live QA).
    if (!values.salary && /\{\{\s*salary\s*\}\}/.test(template.bodyTemplate)) {
      throw invalid(
        `This template shows the salary, but ${staff.name} has no salary set up for ${letterDate(effectiveDate).slice(3)}. Add a salary structure in Payroll first, or choose another template.`,
      );
    }
    const body = fillPlaceholders(template.bodyTemplate, values);
    const subject = dto.subject?.trim() || `${template.title} - ${staff.name}`;

    const pdf = await renderHrLetterPdf({
      schoolName: school.name,
      branchLine: [branch.name, branch.address, branch.phone]
        .filter(Boolean)
        .join(' · '),
      title: template.title,
      subject,
      body,
      issueDate: values.today,
      staffName: staff.name,
      designation,
      employeeNo: values.employeeNo,
    });
    const letterId = randomUUID();
    const storageKey = `hr-letters/${today.slice(0, 4)}/${letterId}.pdf`;
    await this.storage.put(storageKey, pdf, 'application/pdf');
    const who = (staff.employeeNo ?? staff.id.slice(0, 8)).replace(
      /[^A-Za-z0-9-]/g,
      '',
    );

    const letter = await this.prisma.$transaction(async (tx) => {
      const file = await tx.file.create({
        data: {
          schoolId: staff.schoolId,
          purpose: 'DOCUMENT',
          storageKey,
          originalName: `hr-letter-${template.type.toLowerCase()}-${who}.pdf`,
          mime: 'application/pdf',
          size: pdf.length,
          sha256: createHash('sha256').update(pdf).digest('hex'),
          uploadedById: user.id,
          scanStatus: 'CLEAN',
        },
      });
      return tx.hrLetter.create({
        data: {
          id: letterId,
          schoolId: staff.schoolId,
          staffId,
          templateId: template.id,
          type: template.type,
          subject,
          body,
          fileId: file.id,
          issuedById: user.id,
        },
        include: LETTER_INCLUDE,
      });
    });

    this.audit.stage({
      action: 'hr_letter.generate',
      entityType: 'HrLetter',
      entityId: letter.id,
      schoolId: letter.schoolId,
      after: { staffId, type: letter.type, subject: letter.subject },
    });

    return this.mapLetter(letter);
  }

  async listLetters(scope: Scope, staffId: string): Promise<HrLetterDto[]> {
    await this.staffAccess.read(scope, staffId);
    const rows = await this.prisma.hrLetter.findMany({
      where: { staffId },
      include: LETTER_INCLUDE,
      orderBy: { issuedAt: 'desc' },
    });
    return rows.map((r) => this.mapLetter(r));
  }

  async getLetter(scope: Scope, id: string): Promise<HrLetterDto> {
    const row = await this.prisma.hrLetter.findUnique({
      where: { id },
      include: LETTER_INCLUDE,
    });
    if (!row) throw notFound('HR letter');
    await this.staffAccess.read(scope, row.staffId);
    return this.mapLetter(row);
  }

  // ── PDF download ──

  async getDownloadUrl(scope: Scope, id: string): Promise<{ fileUrl: string }> {
    const row = await this.prisma.hrLetter.findUnique({
      where: { id },
      select: { staffId: true, fileId: true },
    });
    if (!row) throw notFound('HR letter');
    await this.staffAccess.read(scope, row.staffId);
    if (!row.fileId) throw notFound('HR letter PDF');
    return { fileUrl: this.signer.sign(row.fileId).url };
  }

  // ── Helpers ──

  /**
   * Templates are school-wide; like other school-wide data (classes,
   * subjects) whoever manages the school or one of its branches may edit
   * them — the principal generates the letters, so they keep the wording.
   */
  private async assertManageTemplates(
    scope: Scope,
    schoolId: string,
  ): Promise<void> {
    if (scope.canManageSchool(schoolId)) return;
    if (scope.branchIds.size > 0) {
      const branches = await this.prisma.branch.count({
        where: { schoolId, id: { in: [...scope.branchIds] } },
      });
      if (branches > 0) return;
    }
    throw forbiddenScope();
  }

  private assertKnownPlaceholders(body: string): void {
    const unknown = unknownPlaceholders(body);
    if (unknown.length === 0) return;
    const names = unknown.map((name) => `{{${name}}}`).join(', ');
    const allowed = Object.keys(HR_LETTER_PLACEHOLDERS)
      .map((name) => `{{${name}}}`)
      .join(', ');
    throw invalid(`Unknown placeholders: ${names}. You can use ${allowed}.`, [
      {
        field: 'bodyTemplate',
        message: `Unknown placeholders: ${names}`,
      },
    ]);
  }

  private mapTemplate(row: {
    id: string;
    schoolId: string;
    type: string;
    title: string;
    bodyTemplate: string;
    status: string;
    createdAt: Date;
    updatedAt: Date;
  }): HrLetterTemplateDto {
    return {
      id: row.id,
      schoolId: row.schoolId,
      type: row.type as HrLetterTemplateDto['type'],
      title: row.title,
      bodyTemplate: row.bodyTemplate,
      status: row.status as HrLetterTemplateDto['status'],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapLetter(row: {
    id: string;
    schoolId: string;
    staffId: string;
    templateId: string;
    type: string;
    subject: string;
    body: string;
    fileId: string | null;
    issuedAt: Date;
    createdAt: Date;
    staff: { id: string; name: string; designation: string };
  }): HrLetterDto {
    return {
      id: row.id,
      schoolId: row.schoolId,
      staffId: row.staffId,
      templateId: row.templateId,
      type: row.type as HrLetterDto['type'],
      subject: row.subject,
      body: row.body,
      staff: {
        id: row.staff.id,
        name: row.staff.name,
        designation: row.staff.designation,
      },
      fileUrl: row.fileId ? this.signer.sign(row.fileId).url : null,
      issuedAt: row.issuedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    };
  }
}
