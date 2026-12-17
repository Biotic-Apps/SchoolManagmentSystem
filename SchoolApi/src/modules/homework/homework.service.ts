import { Injectable } from '@nestjs/common';
import type { Prisma, SubmissionStatus } from '../../generated/prisma/client';
import { parseDate } from '../../core/common/dates';
import {
  conflict,
  forbidden,
  forbiddenScope,
  invalid,
  notFound,
} from '../../core/common/errors/errors';
import { today } from '../../core/common/week';
import type { AuthUser } from '../../core/common/types/auth-user';
import { FileRefService } from '../../core/files/file-ref.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import {
  StudentPlacementService,
  sectionRef,
} from '../school-day/student-placement.service';
import {
  HOMEWORK_INCLUDE,
  HomeworkMapper,
  SUBMISSION_INCLUDE,
} from './homework.mapper';
import type {
  CreateHomeworkDto,
  GradeSubmissionDto,
  HomeworkDto,
  HomeworkQueryDto,
  HomeworkSubmissionDto,
  SubmissionQueryDto,
  SubmitHomeworkDto,
  UpdateHomeworkDto,
} from './dto/homework.dto';

@Injectable()
export class HomeworkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mapper: HomeworkMapper,
    private readonly files: FileRefService,
    private readonly placements: StudentPlacementService,
  ) {}

  // ─── Teacher: CRUD ──────────────────────────────────────────

  async list(scope: Scope, query: HomeworkQueryDto): Promise<HomeworkDto[]> {
    const from = query.from ? parseDate(query.from) : undefined;
    const to = query.to ? parseDate(query.to) : undefined;
    const where: Prisma.HomeworkWhereInput = {
      ...scope.sectionFilter(),
      ...(query.sectionId && { sectionId: query.sectionId }),
      ...(query.branchId && { branchId: query.branchId }),
      ...(query.subjectId && { subjectId: query.subjectId }),
      ...(query.status && { status: query.status as 'ACTIVE' | 'ARCHIVED' }),
      ...(from || to
        ? { dueDate: { ...(from && { gte: from }), ...(to && { lte: to }) } }
        : {}),
    };
    const rows = await this.prisma.homework.findMany({
      where,
      include: HOMEWORK_INCLUDE,
      orderBy: { dueDate: 'desc' },
      take: 200,
    });
    // Batch load graded counts
    const ids = rows.map((r) => r.id);
    const graded = ids.length
      ? await this.prisma.homeworkSubmission.groupBy({
          by: ['homeworkId'],
          where: { homeworkId: { in: ids }, status: 'GRADED' },
          _count: true,
        })
      : [];
    const gradedMap = new Map(graded.map((g) => [g.homeworkId, g._count]));
    return this.mapper.toHomeworkDtos(rows, gradedMap);
  }

  async listForStudent(
    scope: Scope,
    studentId: string,
    query: HomeworkQueryDto,
  ): Promise<HomeworkDto[]> {
    // Parents: own child only; staff: the child's section must be readable
    // (audit S5 — this used to serve any school's student by id).
    scope.assertGuardianStudent(studentId);
    const enrollment = await this.placements.find(studentId);
    if (!enrollment) return [];
    if (!scope.guardian) scope.assertReadSection(sectionRef(enrollment));
    const from = query.from ? parseDate(query.from) : undefined;
    const to = query.to ? parseDate(query.to) : undefined;
    const where: Prisma.HomeworkWhereInput = {
      sectionId: enrollment.sectionId,
      status: 'ACTIVE',
      ...(query.subjectId && { subjectId: query.subjectId }),
      ...(from || to
        ? { dueDate: { ...(from && { gte: from }), ...(to && { lte: to }) } }
        : {}),
    };
    const rows = await this.prisma.homework.findMany({
      where,
      include: HOMEWORK_INCLUDE,
      orderBy: { dueDate: 'desc' },
      take: 200,
    });
    const [dtos, own] = await Promise.all([
      this.mapper.toHomeworkDtos(rows),
      this.prisma.homeworkSubmission.findMany({
        where: { studentId, homeworkId: { in: rows.map((r) => r.id) } },
        select: { homeworkId: true, status: true, marks: true, grade: true },
      }),
    ]);
    // The child's own submission, so a graded card can say "Graded 9/10".
    const mine = new Map(own.map(({ homeworkId, ...s }) => [homeworkId, s]));
    return dtos.map((dto) => ({
      ...dto,
      mySubmission: mine.get(dto.id) ?? null,
    }));
  }

  async create(
    user: AuthUser,
    scope: Scope,
    dto: CreateHomeworkDto,
  ): Promise<HomeworkDto> {
    const section = await this.prisma.section.findUnique({
      where: { id: dto.sectionId },
      select: {
        id: true,
        schoolId: true,
        branchId: true,
        classId: true,
      },
    });
    if (!section) throw notFound('Section');
    scope.assertReadSection({
      id: section.id,
      branchId: section.branchId,
      schoolId: section.schoolId,
    });
    this.assertTeaches(user, scope, section, dto.subjectId);
    const dueDate = parseDate(dto.dueDate);
    if (dueDate < today()) throw invalid('dueDate cannot be in the past');
    // Validate file attachments
    for (const fileId of dto.attachmentFileIds ?? []) {
      await this.files.assertUsable(fileId, {
        schoolId: section.schoolId,
        userId: user.id,
        purposes: ['ATTACHMENT', 'DOCUMENT'],
      });
    }
    const row = await this.prisma.homework.create({
      data: {
        schoolId: section.schoolId,
        branchId: section.branchId,
        classId: section.classId,
        sectionId: dto.sectionId,
        subjectId: dto.subjectId,
        title: dto.title,
        description: dto.description,
        dueDate,
        maxMarks: dto.maxMarks ?? null,
        attachmentFileIds: dto.attachmentFileIds ?? [],
        assignedById: user.id,
      },
      include: HOMEWORK_INCLUDE,
    });
    return this.mapper.toHomeworkDto(row);
  }

  async update(
    user: AuthUser,
    scope: Scope,
    homeworkId: string,
    dto: UpdateHomeworkDto,
  ): Promise<HomeworkDto> {
    const hw = await this.prisma.homework.findUnique({
      where: { id: homeworkId },
      include: {
        section: { select: { id: true, branchId: true, schoolId: true } },
      },
    });
    if (!hw) throw notFound('Homework');
    scope.assertReadSection(hw.section);
    this.assertTeaches(user, scope, hw.section, hw.subjectId);
    if (dto.dueDate !== undefined && parseDate(dto.dueDate) < today())
      throw invalid('dueDate cannot be in the past');
    // Validate new attachments
    if (dto.attachmentFileIds) {
      for (const fileId of dto.attachmentFileIds) {
        await this.files.assertUsable(fileId, {
          schoolId: hw.schoolId,
          userId: user.id,
          purposes: ['ATTACHMENT', 'DOCUMENT'],
        });
      }
    }
    const row = await this.prisma.homework.update({
      where: { id: homeworkId },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.dueDate !== undefined && { dueDate: parseDate(dto.dueDate) }),
        ...(dto.maxMarks !== undefined && { maxMarks: dto.maxMarks }),
        ...(dto.attachmentFileIds !== undefined && {
          attachmentFileIds: dto.attachmentFileIds,
        }),
      },
      include: HOMEWORK_INCLUDE,
    });
    return this.mapper.toHomeworkDto(row);
  }

  async archive(
    user: AuthUser,
    scope: Scope,
    homeworkId: string,
  ): Promise<HomeworkDto> {
    const hw = await this.prisma.homework.findUnique({
      where: { id: homeworkId },
      include: {
        section: { select: { id: true, branchId: true, schoolId: true } },
      },
    });
    if (!hw) throw notFound('Homework');
    scope.assertReadSection(hw.section);
    if (!user.permissions.has('homework.delete')) {
      if (hw.assignedById !== user.id)
        throw forbidden('You can only remove homework you set');
      this.assertTeaches(user, scope, hw.section, hw.subjectId);
    }
    const row = await this.prisma.homework.update({
      where: { id: homeworkId },
      data: { status: 'ARCHIVED' },
      include: HOMEWORK_INCLUDE,
    });
    return this.mapper.toHomeworkDto(row);
  }

  // ─── Student / Parent: Submit ────────────────────────────────

  async submit(
    user: AuthUser,
    scope: Scope,
    homeworkId: string,
    studentId: string,
    dto: SubmitHomeworkDto,
  ): Promise<HomeworkSubmissionDto> {
    scope.assertGuardianStudent(studentId);
    const hw = await this.prisma.homework.findUnique({
      where: { id: homeworkId },
    });
    if (!hw || hw.status !== 'ACTIVE') throw notFound('Homework');
    // Staff submitting on a child's behalf must reach the section (audit S5).
    if (!scope.guardian)
      scope.assertReadSection(homeworkSection(hw), 'Homework');
    // Verify student is enrolled in the homework's section
    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        studentId,
        sectionId: hw.sectionId,
        status: 'ACTIVE',
      },
    });
    if (!enrollment) throw forbidden('Student not enrolled in this class');
    // Validate file attachments
    for (const fileId of dto.fileIds ?? []) {
      await this.files.assertUsable(fileId, {
        schoolId: hw.schoolId,
        userId: user.id,
        purposes: ['ATTACHMENT', 'DOCUMENT'],
      });
    }
    if (!dto.text && !dto.fileIds?.length) {
      throw invalid('Submission must include text or at least one file');
    }
    // A graded submission is final: the teacher returns it to reopen it
    // (re-submitting would silently wipe the marks and feedback).
    const previous = await this.prisma.homeworkSubmission.findUnique({
      where: { homeworkId_studentId: { homeworkId, studentId } },
      select: { status: true },
    });
    if (previous?.status === 'GRADED')
      throw conflict(
        'This homework has been graded; ask the teacher to return it before submitting again',
      );
    const isLate = today() > hw.dueDate;
    const status: SubmissionStatus = isLate ? 'LATE' : 'SUBMITTED';
    // Upsert to allow re-submission
    const row = await this.prisma.homeworkSubmission.upsert({
      where: {
        homeworkId_studentId: { homeworkId, studentId },
      },
      create: {
        homeworkId,
        studentId,
        text: dto.text ?? null,
        fileIds: dto.fileIds ?? [],
        status,
      },
      update: {
        text: dto.text ?? null,
        fileIds: dto.fileIds ?? [],
        submittedAt: new Date(),
        status,
        // Clear previous grading on re-submission
        marks: null,
        grade: null,
        feedback: null,
        gradedById: null,
        gradedAt: null,
      },
      include: SUBMISSION_INCLUDE,
    });
    return this.mapper.toSubmissionDto(row);
  }

  // ─── Teacher: View submissions & grade ──────────────────────

  async listSubmissions(
    scope: Scope,
    homeworkId: string,
    query: SubmissionQueryDto,
  ): Promise<HomeworkSubmissionDto[]> {
    const hw = await this.prisma.homework.findUnique({
      where: { id: homeworkId },
      include: {
        section: { select: { id: true, branchId: true, schoolId: true } },
      },
    });
    if (!hw) throw notFound('Homework');
    scope.assertReadSection(hw.section);
    const where: Prisma.HomeworkSubmissionWhereInput = {
      homeworkId,
      ...(query.status && { status: query.status as SubmissionStatus }),
    };
    const rows = await this.prisma.homeworkSubmission.findMany({
      where,
      include: SUBMISSION_INCLUDE,
      orderBy: { submittedAt: 'desc' },
    });
    return this.mapper.toSubmissionDtos(rows);
  }

  async grade(
    user: AuthUser,
    scope: Scope,
    submissionId: string,
    dto: GradeSubmissionDto,
  ): Promise<HomeworkSubmissionDto> {
    const sub = await this.prisma.homeworkSubmission.findUnique({
      where: { id: submissionId },
      include: {
        homework: {
          include: {
            section: {
              select: { id: true, branchId: true, schoolId: true },
            },
          },
        },
      },
    });
    if (!sub) throw notFound('Submission');
    scope.assertReadSection(sub.homework.section);
    this.assertTeaches(
      user,
      scope,
      sub.homework.section,
      sub.homework.subjectId,
    );
    if (sub.homework.maxMarks != null && dto.marks != null) {
      if (dto.marks > sub.homework.maxMarks) {
        throw invalid(
          `Marks cannot exceed max marks (${sub.homework.maxMarks})`,
        );
      }
    }
    const row = await this.prisma.homeworkSubmission.update({
      where: { id: submissionId },
      data: {
        marks: dto.marks ?? null,
        grade: dto.grade ?? null,
        feedback: dto.feedback ?? null,
        gradedById: user.id,
        gradedAt: new Date(),
        status: 'GRADED',
      },
      include: SUBMISSION_INCLUDE,
    });
    return this.mapper.toSubmissionDto(row);
  }

  async returnSubmission(
    user: AuthUser,
    scope: Scope,
    submissionId: string,
    feedback: string,
  ): Promise<HomeworkSubmissionDto> {
    const sub = await this.prisma.homeworkSubmission.findUnique({
      where: { id: submissionId },
      include: {
        homework: {
          include: {
            section: {
              select: { id: true, branchId: true, schoolId: true },
            },
          },
        },
      },
    });
    if (!sub) throw notFound('Submission');
    scope.assertReadSection(sub.homework.section);
    this.assertTeaches(
      user,
      scope,
      sub.homework.section,
      sub.homework.subjectId,
    );
    const row = await this.prisma.homeworkSubmission.update({
      where: { id: submissionId },
      data: {
        feedback,
        gradedById: user.id,
        gradedAt: new Date(),
        status: 'RETURNED',
      },
      include: SUBMISSION_INCLUDE,
    });
    return this.mapper.toSubmissionDto(row);
  }

  async writableSubjects(
    user: AuthUser,
    scope: Scope,
    sectionId: string,
  ): Promise<{ id: string; name: string }[]> {
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
      select: { id: true, branchId: true, schoolId: true, classId: true },
    });
    if (!section || scope.guardian) throw notFound('Section');
    scope.assertReadSection(section, 'Section');
    const links = await this.prisma.classSubject.findMany({
      where: {
        classId: section.classId,
        status: 'ACTIVE',
        subject: { status: 'ACTIVE' },
      },
      select: { subject: { select: { id: true, name: true } } },
      orderBy: [{ sortOrder: 'asc' }, { subject: { name: 'asc' } }],
    });
    return links
      .map((link) => link.subject)
      .filter((subject) => {
        try {
          this.assertTeaches(user, scope, section, subject.id);
          return true;
        } catch {
          return false;
        }
      });
  }

  /**
   * Same rule as the diary: the subject (or class) teacher of the section,
   * or branch management with teacherwork.proxy.
   */
  private assertTeaches(
    user: AuthUser,
    scope: Scope,
    section: { id: string; branchId: string; schoolId: string },
    subjectId: string,
  ): void {
    if (scope.canTeach(section.id, subjectId)) return;
    if (
      user.permissions.has('teacherwork.proxy') &&
      scope.canManageBranch({
        id: section.branchId,
        schoolId: section.schoolId,
      })
    )
      return;
    throw forbiddenScope('You do not teach this subject in this section');
  }

  // ─── Student / Parent: view own submission & grade ──────────

  async getStudentSubmission(
    scope: Scope,
    homeworkId: string,
    studentId: string,
  ): Promise<HomeworkSubmissionDto | null> {
    scope.assertGuardianStudent(studentId);
    // Staff: the homework's section must be readable (audit S5).
    if (!scope.guardian) {
      const hw = await this.prisma.homework.findUnique({
        where: { id: homeworkId },
        select: { sectionId: true, branchId: true, schoolId: true },
      });
      if (!hw) throw notFound('Homework');
      scope.assertReadSection(homeworkSection(hw), 'Homework');
    }
    const row = await this.prisma.homeworkSubmission.findUnique({
      where: { homeworkId_studentId: { homeworkId, studentId } },
      include: SUBMISSION_INCLUDE,
    });
    if (!row) return null;
    return this.mapper.toSubmissionDto(row);
  }
}

const homeworkSection = (hw: {
  sectionId: string;
  branchId: string;
  schoolId: string;
}) => ({ id: hw.sectionId, branchId: hw.branchId, schoolId: hw.schoolId });
