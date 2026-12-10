import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { UserStatus } from '../../../generated/prisma/client';
import { ListQueryDto } from '../../../core/common/pagination/list-query.dto';

export class UserQueryDto extends ListQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  role?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsIn(Object.values(UserStatus))
  declare status?: UserStatus;
}
