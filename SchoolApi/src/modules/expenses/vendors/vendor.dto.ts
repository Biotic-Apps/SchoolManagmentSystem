import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { RecordStatus } from '../../../generated/prisma/client';
import { ListQueryDto } from '../../../core/common/pagination/list-query.dto';
import { Trim } from '../../../core/common/validation/trim';

export class CreateVendorDto {
  @ApiPropertyOptional({ description: 'Defaults to the caller’s school' })
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  contactPerson?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  ntn?: string;
}

/** Details only; a cleared optional field (empty string) becomes null. */
export class UpdateVendorDto extends PartialType(
  OmitType(CreateVendorDto, ['schoolId', 'email'] as const),
) {
  @ApiPropertyOptional({ description: 'Empty string clears it' })
  @IsOptional()
  @ValidateIf((o: { email?: string }) => o.email !== '')
  @IsEmail()
  email?: string;
}

export class VendorQueryDto extends ListQueryDto {
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class VendorDto {
  id!: string;
  schoolId!: string;
  name!: string;
  contactPerson!: string | null;
  phone!: string | null;
  email!: string | null;
  address!: string | null;
  ntn!: string | null;
  @ApiProperty({ enum: RecordStatus })
  status!: RecordStatus;
  createdAt!: string;
}
