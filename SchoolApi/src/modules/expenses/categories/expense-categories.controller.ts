import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../../../core/common/swagger/api-data.decorator';
import { RequirePermission } from '../../../core/rbac/require-permission.decorator';
import { CurrentScope } from '../../../core/rbac/scope/current-scope.decorator';
import type { Scope } from '../../../core/rbac/scope/scope';
import {
  CreateExpenseCategoryDto,
  ExpenseCategoryDto,
  ExpenseCategoryQueryDto,
  UpdateExpenseCategoryDto,
} from './expense-category.dto';
import { ExpenseCategoriesService } from './expense-categories.service';

@ApiTags('expenses')
@ApiBearerAuth()
@Controller('expense-categories')
export class ExpenseCategoriesController {
  constructor(private readonly categories: ExpenseCategoriesService) {}

  @Get()
  @RequirePermission('expenses.view')
  @ApiData(ExpenseCategoryDto, { isArray: true })
  list(
    @CurrentScope() scope: Scope,
    @Query() query: ExpenseCategoryQueryDto,
  ): Promise<ExpenseCategoryDto[]> {
    return this.categories.list(scope, query);
  }

  @Post()
  @RequirePermission('expenses.add')
  @ApiData(ExpenseCategoryDto)
  create(
    @CurrentScope() scope: Scope,
    @Body() body: CreateExpenseCategoryDto,
  ): Promise<ExpenseCategoryDto> {
    return this.categories.create(scope, body);
  }

  @Patch(':id')
  @RequirePermission('expenses.edit')
  @ApiData(ExpenseCategoryDto)
  update(
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateExpenseCategoryDto,
  ): Promise<ExpenseCategoryDto> {
    return this.categories.update(scope, id, body);
  }

  /** Soft delete: hidden from pickers, existing expenses keep it. */
  @Post(':id/archive')
  @HttpCode(200)
  @RequirePermission('expenses.delete')
  @ApiData(ExpenseCategoryDto)
  archive(
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ExpenseCategoryDto> {
    return this.categories.setStatus(scope, id, 'archive');
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermission('expenses.delete')
  @ApiData(ExpenseCategoryDto)
  restore(
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ExpenseCategoryDto> {
    return this.categories.setStatus(scope, id, 'restore');
  }
}
