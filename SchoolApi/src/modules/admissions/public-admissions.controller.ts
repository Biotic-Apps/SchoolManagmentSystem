import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AdmissionApplication } from '../../generated/prisma/client';
import { isPrismaKnownError } from '../../core/common/errors/prisma-error.mapper';
import { Public } from '../../core/common/decorators/public.decorator';
import { conflict, invalid, notFound } from '../../core/common/errors/errors';
import { toJson } from '../../core/common/prisma-json';
import { AuthThrottle } from '../../core/throttling/auth-throttle.decorator';
import { PrismaService } from '../../core/prisma/prisma.service';
import {
  formatNumber,
  SequenceService,
} from '../../core/sequences/sequence.service';
import { assertOnePrimary } from '../students/registration/guardian-writer';
import { fullName } from '../students/student.mapper';
import { APPLICATION_INCLUDE } from './applications.repository';
import {
  PublicApplicationInputDto,
  PublicApplicationResultDto,
  PublicApplicationStatusDto,
  PublicApplicationStatusQueryDto,
  PublicFormConfigDto,
  type PublicSchoolInfoDto,
} from './dto/public-admission.dto';
import { newPublicRef } from './application-ref';
import { findOpenDuplicate } from './duplicate-application';
import {
  guardianPhoneMatches,
  maskName,
  statusLookupWhere,
} from './public-status-lookup';

type ApplicationWithClass = AdmissionApplication & {
  schoolClass: { name: string };
};

function toApplicationResult(
  row: ApplicationWithClass,
): PublicApplicationResultDto {
  return {
    applicationNo: row.applicationNo,
    publicRef: row.publicRef ?? '',
    childName: row.childName,
    className: row.schoolClass.name,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return isPrismaKnownError(error) && error.code === 'P2002';
}

@ApiTags('public-admissions')
@Public()
@Controller('public/admissions')
export class PublicAdmissionsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: SequenceService,
  ) {}

  @Get('schools/:schoolCode/form-config')
  async formConfig(
    @Param('schoolCode') schoolCode: string,
  ): Promise<PublicFormConfigDto> {
    const school = await this.prisma.school.findUnique({
      where: { code: schoolCode, status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        code: true,
        address: true,
        phone: true,
        email: true,
      },
    });
    if (!school) throw notFound('School');

    const [branches, classes, sessions] = await Promise.all([
      this.prisma.branch.findMany({
        where: { schoolId: school.id, status: 'ACTIVE' },
        select: { id: true, code: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.schoolClass.findMany({
        where: { schoolId: school.id, status: 'ACTIVE' },
        select: { id: true, name: true, levelOrder: true },
        orderBy: { levelOrder: 'asc' },
      }),
      this.prisma.academicSession.findMany({
        where: { schoolId: school.id, status: 'ACTIVE' },
        select: { id: true, name: true, branchId: true },
        orderBy: { name: 'desc' },
      }),
    ]);

    const schoolInfo: PublicSchoolInfoDto = {
      name: school.name,
      code: school.code,
      address: school.address,
      phone: school.phone,
      email: school.email,
      logoUrl: null,
    };

    return {
      school: schoolInfo,
      branches,
      classes,
      sessions,
    };
  }

  @Post('schools/:schoolCode/apply')
  // Anti-spam (audit S9 follow-up): 20 applications an hour per client IP — enough for a
  // school office entering forms for parents, far too few for a bot.
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  async apply(
    @Param('schoolCode') schoolCode: string,
    @Body() dto: PublicApplicationInputDto,
  ): Promise<PublicApplicationResultDto> {
    assertOnePrimary(dto.guardians);

    const school = await this.prisma.school.findUnique({
      where: { code: schoolCode, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!school) throw notFound('School');

    const session = await this.prisma.academicSession.findUnique({
      where: { id: dto.sessionId },
      select: { id: true, schoolId: true, branchId: true },
    });
    if (!session || session.schoolId !== school.id)
      throw invalid('Invalid session for this school');
    if (session.branchId !== dto.branchId)
      throw invalid('Session does not belong to the selected branch');

    const schoolClass = await this.prisma.schoolClass.findUnique({
      where: { id: dto.classId },
      select: { id: true, schoolId: true, name: true },
    });
    if (!schoolClass || schoolClass.schoolId !== school.id)
      throw invalid('Invalid class for this school');

    const branch = await this.prisma.branch.findUnique({
      where: { id: dto.branchId },
      select: { id: true, schoolId: true },
    });
    if (!branch || branch.schoolId !== school.id)
      throw invalid('Invalid branch for this school');

    // Idempotency (audit W13): the same form submitted twice (double Enter,
    // retry after a timeout) returns the application it already created.
    const replay = await this.findByClientRequest(
      school.id,
      dto.clientRequestId,
    );
    if (replay) return replay;
    // The reference is not repeated here: knowing a child's name, birthday
    // and phone must not reveal another family's application.
    if (
      await findOpenDuplicate(this.prisma, school.id, dto.child, dto.guardians)
    )
      throw conflict(
        'An application for this child is already in progress. Check its status with the reference you were given, or contact the school office.',
      );

    const childFullName = fullName(dto.child);
    const year = new Date().getUTCFullYear();

    let row: ApplicationWithClass;
    try {
      row = await this.prisma.$transaction(async (tx) => {
        const seq = await this.sequences.next(
          tx,
          `application:${dto.branchId}:${year}`,
        );
        return tx.admissionApplication.create({
          data: {
            schoolId: school.id,
            branchId: dto.branchId,
            sessionId: dto.sessionId,
            classId: dto.classId,
            applicationNo: formatNumber('APP', year, seq),
            publicRef: newPublicRef(),
            childName: childFullName,
            child: toJson(dto.child),
            guardians: toJson(dto.guardians),
            notes: dto.notes,
            clientRequestId: dto.clientRequestId,
          },
          include: APPLICATION_INCLUDE,
        });
      });
    } catch (error) {
      // Two concurrent submits with one id: the loser returns the winner's row.
      if (isUniqueViolation(error)) {
        const winner = await this.findByClientRequest(
          school.id,
          dto.clientRequestId,
        );
        if (winner) return winner;
      }
      throw error;
    }

    return toApplicationResult(row);
  }

  private async findByClientRequest(
    schoolId: string,
    clientRequestId: string | undefined,
  ): Promise<PublicApplicationResultDto | null> {
    if (!clientRequestId) return null;
    const existing = await this.prisma.admissionApplication.findUnique({
      where: { schoolId_clientRequestId: { schoolId, clientRequestId } },
      include: { schoolClass: { select: { name: true } } },
    });
    return existing ? toApplicationResult(existing) : null;
  }

  /**
   * Status of one application: school code + the application's random
   * reference (or, for families who only have it, the application number) +
   * a guardian phone from the application. POST keeps the phone out of URLs and logs;
   * the strict per-IP auth throttle slows guessing. Any mismatch is the same
   * 404, and the child's name comes back masked.
   */
  @Post('schools/:schoolCode/status')
  @HttpCode(200)
  @AuthThrottle()
  async status(
    @Param('schoolCode') schoolCode: string,
    @Body() dto: PublicApplicationStatusQueryDto,
  ): Promise<PublicApplicationStatusDto> {
    const school = await this.prisma.school.findUnique({
      where: { code: schoolCode, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!school) throw notFound('Application');
    const where = statusLookupWhere(dto);
    if (!where) throw notFound('Application');
    // Numbers are per branch, so one school may hold the same number twice.
    const rows = await this.prisma.admissionApplication.findMany({
      where: { schoolId: school.id, ...where },
      include: { schoolClass: { select: { name: true } } },
      take: 20,
    });
    const row = rows.find((r) =>
      guardianPhoneMatches(r.guardians, dto.guardianPhone),
    );
    if (!row) throw notFound('Application');

    return {
      applicationNo: row.applicationNo,
      publicRef: row.publicRef,
      childName: maskName(row.childName),
      className: row.schoolClass.name,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
