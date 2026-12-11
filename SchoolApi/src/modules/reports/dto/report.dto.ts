import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { JOB_STATUSES, type JobStatus } from '../../tasks/job-status.dto';
import {
  PARAM_PICKERS,
  REPORT_FORMATS,
  type ParamPicker,
  type ParamType,
  type ReportFormatName,
} from '../report-catalog';

export class ReportParamDto {
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['uuid', 'month', 'date', 'int'] }) type!: ParamType;
  @ApiProperty() required!: boolean;
  @ApiProperty({ example: 'Branch' }) label!: string;
  @ApiPropertyOptional({
    enum: PARAM_PICKERS,
    description: 'For uuid params: which entity to pick',
  })
  picker?: ParamPicker;
}

export class ReportCatalogEntryDto {
  @ApiProperty() key!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ enum: REPORT_FORMATS, isArray: true })
  formats!: ReportFormatName[];
  @ApiProperty({ type: ReportParamDto, isArray: true })
  params!: ReportParamDto[];
}

export class CreateReportDto {
  @ApiProperty({ example: 'fees.aging' })
  @IsString()
  @MaxLength(50)
  key!: string;

  @ApiPropertyOptional({
    type: Object,
    example: { branchId: '…', month: '2026-09' },
  })
  @IsOptional()
  @IsObject()
  params?: Record<string, unknown>;

  @ApiProperty({ enum: REPORT_FORMATS })
  @IsIn(REPORT_FORMATS)
  format!: ReportFormatName;
}

export class ReportJobDto {
  @ApiProperty() jobId!: string;
}

export class ReportJobsQueryDto {
  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class ReportStatusDto {
  @ApiProperty({ enum: JOB_STATUSES }) status!: JobStatus;
  @ApiProperty({ nullable: true }) fileUrl!: string | null;
  @ApiPropertyOptional({ description: 'Rows in the report (when DONE)' })
  count?: number;
  @ApiPropertyOptional() error?: string;
}

/** One of the caller's own exports (Recent exports survives a reload). */
export class ReportJobSummaryDto extends ReportStatusDto {
  @ApiProperty() jobId!: string;
  @ApiProperty({ example: 'fees.aging' }) key!: string;
  @ApiProperty({ example: 'Fee aging' }) name!: string;
  /** Month or date range of the run; null for "as of today" reports. */
  @ApiProperty({ type: String, nullable: true, example: 'Nov 2026' })
  period!: string | null;
  @ApiProperty({ enum: REPORT_FORMATS, nullable: true })
  format!: ReportFormatName | null;
  @ApiProperty() startedAt!: string;
}
