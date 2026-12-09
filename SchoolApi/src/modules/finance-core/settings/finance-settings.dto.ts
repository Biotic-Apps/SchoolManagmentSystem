import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsDateOnly } from '../../../core/common/validation/is-date-only';

export class FinanceSettingsQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  branchId!: string;
}

export class UpdateFinanceSettingsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  branchId!: string;

  /** Last closed day (inclusive); null reopens every period. */
  @ApiPropertyOptional({ nullable: true, format: 'date' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsDateOnly()
  booksClosedUntil?: string | null;

  /** Advance credit a counter payment may create without confirmation. */
  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  maxAdvanceMinor?: number;
}

export class FinanceSettingsDto {
  branchId!: string;
  booksClosedUntil!: string | null;
  maxAdvanceMinor!: number;
}
