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
import { ApiData } from '../../core/common/swagger/api-data.decorator';
import { RequirePermission } from '../../core/rbac/require-permission.decorator';
import { CurrentScope } from '../../core/rbac/scope/current-scope.decorator';
import type { Scope } from '../../core/rbac/scope/scope';
import {
  CreateIncomeCategoryDto,
  IncomeCategoryDto,
  IncomeCategoryQueryDto,
  UpdateIncomeCategoryDto,
} from './dto/income-category.dto';
import { IncomeCategoriesService } from './income-categories.service';

@ApiTags('income')
@ApiBearerAuth()
@Controller('income-categories')
export class IncomeCategoriesController {
  constructor(private readonly categories: IncomeCategoriesService) {}

  @Get()
  @RequirePermission('expenses.view')
  @ApiData(IncomeCategoryDto, { isArray: true })
  list(
    @CurrentScope() scope: Scope,
    @Query() query: IncomeCategoryQueryDto,
  ): Promise<IncomeCategoryDto[]> {
    return this.categories.list(scope, query);
  }

  @Post()
  @RequirePermission('expenses.add')
  @ApiData(IncomeCategoryDto)
  create(
    @CurrentScope() scope: Scope,
    @Body() body: CreateIncomeCategoryDto,
  ): Promise<IncomeCategoryDto> {
    return this.categories.create(scope, body);
  }

  @Patch(':id')
  @RequirePermission('expenses.edit')
  @ApiData(IncomeCategoryDto)
  update(
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateIncomeCategoryDto,
  ): Promise<IncomeCategoryDto> {
    return this.categories.update(scope, id, body);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @RequirePermission('expenses.delete')
  @ApiData(IncomeCategoryDto)
  archive(
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<IncomeCategoryDto> {
    return this.categories.setStatus(scope, id, 'archive');
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermission('expenses.delete')
  @ApiData(IncomeCategoryDto)
  restore(
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<IncomeCategoryDto> {
    return this.categories.setStatus(scope, id, 'restore');
  }
}
