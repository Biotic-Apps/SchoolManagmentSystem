import type { ApplicationStatus } from '../../../generated/prisma/client';
import { DocumentDto } from '../../documents/dto/document.dto';
import { ChildInputDto } from '../../students/dto/child-input.dto';
import { PrimaryGuardianInputDto } from '../../students/dto/guardian-input.dto';
import { MedicalInputDto } from '../../students/dto/medical-input.dto';
import { ParentLoginDto } from '../../students/dto/parent-login.dto';
import { AdmissionFeeDto } from './application-input.dto';

export class EntranceTestDto {
  scheduledAt!: string;
  venue!: string | null;
  score!: number | null;
  maxScore!: number | null;
  remarks!: string | null;
}

export class ApplicationDto {
  id!: string;
  applicationNo!: string;
  /** Random reference the family uses to check status (null only if never set). */
  publicRef!: string | null;
  branchId!: string;
  sessionId!: string;
  classId!: string;
  className!: string;
  status!: ApplicationStatus;
  child!: ChildInputDto;
  guardians!: PrimaryGuardianInputDto[];
  medical!: MedicalInputDto | null;
  notes!: string | null;
  waitlistPosition!: number | null;
  test!: EntranceTestDto | null;
  documents!: DocumentDto[];
  decisionReason!: string | null;
  /**
   * What the office recorded at confirmation; a PAID fee is also booked in
   * finance (invoice and receipt).
   */
  admissionFee!: AdmissionFeeDto | null;
  studentId!: string | null;
  createdAt!: string;
}

export class ConfirmedApplicationDto {
  application!: ApplicationDto;
  studentId!: string;
  admissionNo!: string;
  /** Guardian sign-ins created at admission; temporary passwords are shown once. */
  parentLogins!: ParentLoginDto[];
}
