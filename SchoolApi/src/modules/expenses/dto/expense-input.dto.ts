import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ExpenseStatus, PaymentMethod } from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../../core/common/pagination/pagination-query.dto';
import {
  IsDateOnly,
  IsOptionalDateOnly,
} from '../../../core/common/validation/is-date-only';
import { Trim } from '../../../core/common/validation/trim';
import { MAX_AMOUNT_MESSAGE, MAX_AMOUNT_MINOR } from '../../finance-core/money';

export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export class RecurringInputDto {
  @ApiProperty({ example: true })
  @Equals(true)
  monthly!: true;

  @ApiPropertyOptional({
    example: '2027-03',
    description: 'Last month (YYYY-MM)',
  })
  @IsOptional()
  @Matches(MONTH, { message: 'untilMonth must be YYYY-MM' })
  untilMonth?: string;
}

export class CreateExpenseDto {
  @IsUUID()
  branchId!: string;

  @IsUUID()
  categoryId!: string;

  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR, { message: MAX_AMOUNT_MESSAGE })
  amountMinor!: number;

  @IsDateOnly()
  billDate!: string;

  @IsOptionalDateOnly()
  dueDate?: string;

  @IsOptional()
  @IsUUID()
  billFileId?: string;

  @ApiPropertyOptional({ type: RecurringInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RecurringInputDto)
  recurring?: RecurringInputDto;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateExpenseDto extends PartialType(
  OmitType(CreateExpenseDto, ['branchId'] as const),
) {}

export class ExpenseQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @ApiPropertyOptional({ enum: ExpenseStatus })
  @IsOptional()
  @IsIn(Object.values(ExpenseStatus))
  status?: ExpenseStatus;

  @ApiPropertyOptional({ description: 'Bill date from (inclusive)' })
  @IsOptionalDateOnly()
  from?: string;

  @ApiPropertyOptional({ description: 'Bill date to (inclusive)' })
  @IsOptionalDateOnly()
  to?: string;
}

export class ExpensePaymentInputDto {
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR, { message: MAX_AMOUNT_MESSAGE })
  amountMinor!: number;

  @ApiProperty({ enum: PaymentMethod })
  @IsIn(Object.values(PaymentMethod))
  method!: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;

  @IsDateOnly()
  paidOn!: string;

  /** Idempotency key: a retried or double-clicked POST pays once (audit F-04). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  clientRequestId?: string;
}

/** Why a recorded expense payment is voided (kept on the payment and in the audit log). */
export class VoidExpensePaymentDto {
  @Trim()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

/** Why an approved, unpaid bill is being cancelled (kept on the bill and in the audit log). */
export class CancelExpenseDto {
  @Trim()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

/** Optional note when deleting a draft (kept when the draft had approval history). */
export class DeleteExpenseDto {
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
