import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Trim } from '../../../core/common/validation/trim';

export class CreateExpenseCategoryDto {
  @ApiPropertyOptional({ description: 'Defaults to the caller’s school' })
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({
    description: 'Upper snake case; derived from the name when omitted',
  })
  @IsOptional()
  @Matches(/^[A-Z][A-Z0-9_]{1,29}$/, {
    message: 'code must be UPPER_SNAKE_CASE (2–30 chars)',
  })
  code?: string;
}

/** Only the name changes; the code is what other records (PO bills) refer to. */
export class UpdateExpenseCategoryDto {
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;
}

export class ExpenseCategoryQueryDto {
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    description: 'Also list archived categories (management screens)',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeArchived?: boolean;
}

export class ExpenseCategoryDto {
  id!: string;
  schoolId!: string;
  code!: string;
  name!: string;
  status!: string;
}
