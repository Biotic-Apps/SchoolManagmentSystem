import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../core/common/decorators/current-user.decorator';
import { ApiData } from '../../../core/common/swagger/api-data.decorator';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { RequirePermission } from '../../../core/rbac/require-permission.decorator';
import { CurrentScope } from '../../../core/rbac/scope/current-scope.decorator';
import type { Scope } from '../../../core/rbac/scope/scope';
import {
  FinanceSettingsDto,
  FinanceSettingsQueryDto,
  UpdateFinanceSettingsDto,
} from './finance-settings.dto';
import { FinanceSettingsService } from './finance-settings.service';

/** Branch finance rules: books closed up to a date (F-12), advance limit (F-05). */
@ApiTags('payments')
@ApiBearerAuth()
@Controller('finance/settings')
export class FinanceSettingsController {
  constructor(private readonly settings: FinanceSettingsService) {}

  @Get()
  @RequirePermission('fees.view')
  @ApiData(FinanceSettingsDto)
  get(
    @CurrentScope() scope: Scope,
    @Query() query: FinanceSettingsQueryDto,
  ): Promise<FinanceSettingsDto> {
    return this.settings.get(scope, query.branchId);
  }

  /**
   * fees.approve may close the books further; reopening them or changing the
   * advance limit is checked in the service: principal or super admin only.
   */
  @Put()
  @RequirePermission('fees.approve')
  @ApiData(FinanceSettingsDto)
  update(
    @CurrentUser() user: AuthUser,
    @CurrentScope() scope: Scope,
    @Body() body: UpdateFinanceSettingsDto,
  ): Promise<FinanceSettingsDto> {
    return this.settings.update(user, scope, body);
  }
}
