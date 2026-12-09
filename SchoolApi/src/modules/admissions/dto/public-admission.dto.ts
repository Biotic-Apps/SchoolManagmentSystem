import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { ApplicationStatus } from '../../../generated/prisma/client';
import { ChildInputDto } from '../../students/dto/child-input.dto';
import { PrimaryGuardianInputDto } from '../../students/dto/guardian-input.dto';

// ── Input DTOs ──────────────────────────────────────────────

export class PublicApplicationInputDto {
  /**
   * Honeypot: hidden in the web form, so people leave it empty; bots that fill every
   * field are refused.
   */
  @IsOptional()
  @IsString()
  @MaxLength(0, { message: 'Invalid submission' })
  website?: string;

  @IsUUID()
  branchId!: string;

  @IsUUID()
  sessionId!: string;

  @IsUUID()
  classId!: string;

  @ValidateNested()
  @Type(() => ChildInputDto)
  child!: ChildInputDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => PrimaryGuardianInputDto)
  guardians!: PrimaryGuardianInputDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /**
   * One per filled-in form (audit W13): a second submit with the same id
   * returns the first application instead of creating another.
   */
  @IsOptional()
  @IsUUID()
  clientRequestId?: string;
}

/**
 * Status lookup: the application reference (random) or, for applications
 * made before references existed, the application number (guessable); a
 * guardian phone is required either way.
 */
export class PublicApplicationStatusQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/\S/, { message: 'reference is required' })
  reference?: string;

  @ValidateIf((o: PublicApplicationStatusQueryDto) => o.reference === undefined)
  @IsString()
  @MaxLength(40)
  @Matches(/\S/, { message: 'applicationNo is required' })
  applicationNo?: string;

  /** A guardian phone given on the application. */
  @IsString()
  @MaxLength(30)
  @Matches(/(?:\d\D*){7,}/, { message: 'guardianPhone must be a phone number' })
  guardianPhone!: string;
}

// ── Output DTOs ─────────────────────────────────────────────

export class PublicBranchDto {
  id!: string;
  code!: string;
  name!: string;
}

export class PublicClassDto {
  id!: string;
  name!: string;
  levelOrder!: number;
}

export class PublicSessionDto {
  id!: string;
  name!: string;
  branchId!: string;
}

export class PublicSchoolInfoDto {
  name!: string;
  code!: string;
  address!: string | null;
  phone!: string | null;
  email!: string | null;
  logoUrl!: string | null;
}

export class PublicFormConfigDto {
  school!: PublicSchoolInfoDto;
  branches!: PublicBranchDto[];
  classes!: PublicClassDto[];
  sessions!: PublicSessionDto[];
}

export class PublicApplicationResultDto {
  applicationNo!: string;
  /** Give this (not the number) with a guardian phone to check the status. */
  publicRef!: string;
  childName!: string;
  className!: string;
  status!: ApplicationStatus;
  createdAt!: string;
}

export class PublicApplicationStatusDto {
  applicationNo!: string;
  publicRef!: string | null;
  /** Masked (initials only): the lookup is public. */
  childName!: string;
  className!: string;
  status!: ApplicationStatus;
  createdAt!: string;
}
