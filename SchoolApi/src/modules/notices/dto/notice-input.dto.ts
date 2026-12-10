import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { NoticeStatus } from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../../core/common/pagination/pagination-query.dto';
import { IsOptionalDateOnly } from '../../../core/common/validation/is-date-only';
import { Trim } from '../../../core/common/validation/trim';

export class NoticeAudienceInputDto {
  @IsOptional()
  @IsBoolean()
  schoolWide?: boolean;

  /**
   * The school a `schoolWide` notice is for. Needed by authors without a
   * school of their own (super admin); others default to their own school.
   */
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  branchIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  classIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  sectionIds?: string[];

  @IsOptional()
  @IsBoolean()
  staffOnly?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  guardianIds?: string[];
}

export class UpdateNoticeDto {
  @Trim()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @Trim()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NoticeAudienceInputDto)
  audience?: NoticeAudienceInputDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];

  @IsOptionalDateOnly()
  expiresOn?: string;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class CreateNoticeDto {
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body!: string;

  @ValidateNested()
  @Type(() => NoticeAudienceInputDto)
  audience!: NoticeAudienceInputDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];

  @IsOptionalDateOnly()
  expiresOn?: string;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class NoticeQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsIn(Object.values(NoticeStatus))
  status?: NoticeStatus;

  /** Parent view of one child: only notices that concern that child. */
  @IsOptional()
  @IsUUID()
  studentId?: string;
}
