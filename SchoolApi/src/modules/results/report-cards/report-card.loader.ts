import { Injectable } from '@nestjs/common';
import { notFound } from '../../../core/common/errors/errors';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { SchoolLogoReader } from '../../guardians/login-slips/school-logo.reader';
import { fullName } from '../../students/student.mapper';
import { decimalToNumber } from '../shared/hundredths';
import type { SubjectResult } from '../results/result-calculator';
import { subjectsOf } from '../results/result.mapper';
import type { Standing } from '../results/standings';
import { StandingsReader } from '../results/standings.reader';
import type { StudentSkillDto } from '../skills/dto/skill.dto';
import { SkillCardReader } from '../skills/skill-card.reader';
import type { PdfPageSize } from '../../generated-docs/pdf-builder';
import { pdfPageSize } from './report-card-paper';
import { showsLogo } from './report-card.layout';

/** Logos already read during one print run, by school id. */
export type LogoCache = Map<string, Promise<Buffer | null>>;

export interface ReportCardContent {
  schoolName: string;
  branchLine: string;
  examName: string;
  studentName: string;
  admissionNo: string;
  className: string;
  sectionName: string;
  rollNo: number | null;
  sessionName: string;
  subjects: SubjectResult[];
  totalMarks: number | null;
  maxTotal: number;
  percent: number;
  grade: string;
  passed: boolean;
  position: number | null;
  standing: Standing | undefined;
  remarks: string | null;
  teacherRemark: string | null;
  skills: StudentSkillDto[];
  scaleKey: string;
  /** Grading scheme bands of the exam, highest first. */
  gradeBands: { grade: string; minPercent: number; maxPercent: number }[];

  // Template settings (null = use defaults)
  templateName: string | null;
  showGradingScale: boolean;
  showSkills: boolean;
  showRemarks: boolean;
  showAttendance: boolean;
  showPosition: boolean;
  landscape: boolean;
  /** pdfkit page size from the template (A4 by default). */
  pageSize: PdfPageSize;
  customSignatures: string[] | null;
  customFooterText: string | null;
  customHeaderOverrides: {
    showLogo?: boolean;
    schoolName?: string;
    subtitle?: string;
    address?: string;
    phone?: string;
  } | null;
  attendanceSummary: { present: number; absent: number; total: number } | null;
  /** School logo (PNG/JPEG) when the template shows it and one is set. */
  logo: Buffer | null;
}

/** Everything a report card prints, for one ExamResult. */
@Injectable()
export class ReportCardLoader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly standings: StandingsReader,
    private readonly skills: SkillCardReader,
    private readonly logos: SchoolLogoReader,
  ) {}

  /** Present (late and half day count as present) and absent days; leave is left out. */
  private async attendanceSummary(
    studentId: string,
    from: Date,
    to: Date,
  ): Promise<ReportCardContent['attendanceSummary']> {
    const rows = await this.prisma.attendanceEntry.groupBy({
      by: ['status'],
      where: {
        studentId,
        register: {
          date: { gte: from, lte: to },
          status: { in: ['SUBMITTED', 'LOCKED'] },
        },
      },
      _count: { _all: true },
    });
    const count = (status: string) =>
      rows.find((row) => row.status === status)?._count._all ?? 0;
    const present = count('PRESENT') + count('LATE') + count('HALF_DAY');
    const absent = count('ABSENT');
    return { present, absent, total: present + absent };
  }

  async load(
    resultId: string,
    templateId?: string,
    logoCache?: LogoCache,
  ): Promise<ReportCardContent> {
    const result = await this.prisma.examResult.findUniqueOrThrow({
      where: { id: resultId },
      include: {
        exam: {
          include: {
            gradingScheme: {
              select: {
                bands: {
                  select: { grade: true, minPercent: true, maxPercent: true },
                },
              },
            },
          },
        },
        student: {
          select: { firstName: true, lastName: true, admissionNo: true },
        },
      },
    });
    const [school, branch, section, session, enrollment] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: result.schoolId } }),
      this.prisma.branch.findUniqueOrThrow({ where: { id: result.branchId } }),
      this.prisma.section.findUniqueOrThrow({
        where: { id: result.sectionId },
        include: { schoolClass: { select: { name: true } } },
      }),
      this.prisma.academicSession.findUniqueOrThrow({
        where: { id: result.exam.sessionId },
      }),
      this.prisma.enrollment.findFirst({
        where: { studentId: result.studentId, sectionId: result.sectionId },
        orderBy: { startDate: 'desc' },
        select: { rollNo: true },
      }),
    ]);
    const [standings, skills, scaleKey] = await Promise.all([
      this.standings.of([result]),
      this.skills.of(result.examId, result.studentId),
      this.skills.scaleKey(result.branchId),
    ]);

    // Load template: explicit ID > branch default > school default
    const template = await this.resolveTemplate(
      templateId,
      result.branchId,
      result.schoolId,
    );

    // Live QA: "Show attendance" printed nothing. Days marked in submitted
    // registers from the session start to when results were computed.
    const attendanceSummary = template?.showAttendance
      ? await this.attendanceSummary(
          result.studentId,
          session.startDate,
          result.exam.computedAt ?? new Date(),
        )
      : null;

    const layout = (template?.layout ?? {}) as Record<string, unknown>;
    const header = (template?.header ?? {}) as Record<string, unknown>;

    const customHeaderOverrides: ReportCardContent['customHeaderOverrides'] =
      template
        ? {
            showLogo: header.showLogo as boolean | undefined,
            schoolName: header.schoolName as string | undefined,
            subtitle: header.subtitle as string | undefined,
            address: header.address as string | undefined,
            phone: header.phone as string | undefined,
          }
        : null;
    const logo = showsLogo({ customHeaderOverrides })
      ? await this.logo(result.schoolId, logoCache)
      : null;

    return {
      schoolName: school.name,
      branchLine: [branch.name, branch.address, branch.phone]
        .filter(Boolean)
        .join(' · '),
      examName: result.exam.name,
      studentName: fullName(result.student),
      admissionNo: result.student.admissionNo,
      className: section.schoolClass.name,
      sectionName: section.name,
      rollNo: enrollment?.rollNo ?? null,
      sessionName: session.name,
      subjects: subjectsOf(result),
      totalMarks: decimalToNumber(result.totalMarks),
      maxTotal: result.maxTotal,
      percent: decimalToNumber(result.percent) ?? 0,
      grade: result.grade,
      passed: result.passed,
      position: result.position,
      standing: standings.get(`${result.examId}:${result.studentId}`),
      remarks: result.remarks,
      teacherRemark: result.teacherRemark,
      skills,
      scaleKey,
      gradeBands: [...result.exam.gradingScheme.bands].sort(
        (a, b) => b.minPercent - a.minPercent,
      ),

      // Template fields
      templateName: template?.name ?? null,
      showGradingScale: template?.showGradingScale ?? true,
      showSkills: template?.showSkills ?? true,
      showRemarks: template?.showRemarks ?? true,
      showAttendance: template?.showAttendance ?? false,
      showPosition: template?.showPosition ?? true,
      landscape: layout.orientation === 'landscape',
      pageSize: pdfPageSize(layout.paperSize),
      customSignatures: template ? (template.signatures as string[]) : null,
      customFooterText: template?.footerText ?? null,
      customHeaderOverrides,
      attendanceSummary,
      logo,
    };
  }

  private logo(schoolId: string, cache?: LogoCache): Promise<Buffer | null> {
    if (!cache) return this.logos.read(schoolId);
    let pending = cache.get(schoolId);
    if (!pending) {
      pending = this.logos.read(schoolId);
      cache.set(schoolId, pending);
    }
    return pending;
  }

  /** Resolve the template by explicit ID, branch default, or school default. */
  private async resolveTemplate(
    templateId: string | undefined,
    branchId: string,
    schoolId: string,
  ) {
    if (templateId) {
      // Only this school's templates (school-wide or this branch's): another
      // school's header/footer/signatures must not leak in (audit S17).
      const chosen = await this.prisma.reportCardTemplate.findFirst({
        where: {
          id: templateId,
          schoolId,
          OR: [{ branchId: null }, { branchId }],
        },
      });
      if (!chosen) throw notFound('Report card template');
      return chosen;
    }
    // Branch-level default
    const branchDefault = await this.prisma.reportCardTemplate.findFirst({
      where: { branchId, isDefault: true },
      orderBy: { createdAt: 'desc' },
    });
    if (branchDefault) return branchDefault;
    // School-level default (branchId null)
    return this.prisma.reportCardTemplate.findFirst({
      where: { schoolId, branchId: null, isDefault: true },
      orderBy: { createdAt: 'desc' },
    });
  }
}
