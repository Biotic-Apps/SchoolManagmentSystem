import { IsArray, IsOptional, IsUUID, ValidateIf } from 'class-validator';

export class FamilyChallanDto {
  /** Optional: limit to one branch. Omitted, every open invoice of the family is printed (one header per branch). */
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  guardianId?: string;

  @ValidateIf((o: FamilyChallanDto) => !o.guardianId)
  @IsArray()
  @IsUUID('all', { each: true })
  studentIds?: string[];
}
