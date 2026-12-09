import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, Matches } from 'class-validator';

export class FinanceDashboardQueryDto {
  /** Default: all branches the caller manages. */
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  /** `YYYY-MM`; default the current month (school time zone). */
  @ApiPropertyOptional({ example: '2026-10' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month must be YYYY-MM' })
  month?: string;
}

export class FinanceDashboardDto {
  branchId!: string | null;
  month!: string;
  /** Issued, not cancelled invoices of the month, all sources (accrual; audit F-14). */
  billedMinor!: number;
  /** Payments received in the month minus refunds paid out in the month. */
  collectedMinor!: number;
  /** Payments received in the month, before refunds. */
  collectedGrossMinor!: number;
  /** Refunds paid out in the month. */
  refundedMinor!: number;
  outstandingMinor!: number;
  overdueMinor!: number;
  /** collected / billed as a fraction, 2 decimals (0.87 = 87%); above 1 when arrears or advances are collected (1.6 = 160%). */
  collectionRate!: number;
  /** Approved expense bills dated in the month (accrual, not payments made). */
  expensesMinor!: number;
  /** Net pay of the month's approved payroll (accrual, not salaries paid). */
  payrollMinor!: number;
  todayCollectedMinor!: number;
  currency!: string;
}
