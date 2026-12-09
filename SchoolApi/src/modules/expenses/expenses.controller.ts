import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../core/common/decorators/current-user.decorator';
import type { PageResult } from '../../core/common/pagination/page-result';
import { ApiData, ApiPage } from '../../core/common/swagger/api-data.decorator';
import type { AuthUser } from '../../core/common/types/auth-user';
import { RequirePermission } from '../../core/rbac/require-permission.decorator';
import { CurrentScope } from '../../core/rbac/scope/current-scope.decorator';
import type { Scope } from '../../core/rbac/scope/scope';
import {
  CancelExpenseDto,
  CreateExpenseDto,
  DeleteExpenseDto,
  ExpensePaymentInputDto,
  VoidExpensePaymentDto,
  ExpenseQueryDto,
  UpdateExpenseDto,
} from './dto/expense-input.dto';
import { ExpenseDto } from './dto/expense.dto';
import { ExpenseActionsService } from './expense-actions.service';
import { ExpenseRemovalService } from './expense-removal.service';
import { ExpensesService } from './expenses.service';

@ApiTags('expenses')
@ApiBearerAuth()
@Controller('expenses')
export class ExpensesController {
  constructor(
    private readonly expenses: ExpensesService,
    private readonly actions: ExpenseActionsService,
    private readonly removal: ExpenseRemovalService,
  ) {}

  @Get()
  @RequirePermission('expenses.view')
  @ApiPage(ExpenseDto)
  list(
    @CurrentScope() scope: Scope,
    @Query() query: ExpenseQueryDto,
  ): Promise<PageResult<ExpenseDto>> {
    return this.expenses.list(scope, query);
  }

  @Post()
  @RequirePermission('expenses.add')
  @ApiData(ExpenseDto)
  create(
    @CurrentUser() user: AuthUser,
    @CurrentScope() scope: Scope,
    @Body() body: CreateExpenseDto,
  ): Promise<ExpenseDto> {
    return this.expenses.create(user, scope, body);
  }

  @Get(':id')
  @RequirePermission('expenses.view')
  @ApiData(ExpenseDto)
  get(
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ExpenseDto> {
    return this.expenses.get(scope, id);
  }

  @Patch(':id')
  @RequirePermission('expenses.add', 'expenses.edit')
  @ApiData(ExpenseDto)
  update(
    @CurrentUser() user: AuthUser,
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateExpenseDto,
  ): Promise<ExpenseDto> {
    return this.expenses.update(user, scope, id, body);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @RequirePermission('expenses.add', 'expenses.submit')
  @ApiData(ExpenseDto)
  submit(
    @CurrentUser() user: AuthUser,
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ExpenseDto> {
    return this.actions.submit(user, scope, id);
  }

  @Post(':id/payments')
  @RequirePermission('expenses.edit')
  @ApiData(ExpenseDto)
  pay(
    @CurrentUser() user: AuthUser,
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ExpensePaymentInputDto,
  ): Promise<ExpenseDto> {
    return this.actions.pay(user, scope, id, body);
  }

  /** Voids a recorded payment (approver, not the payer; audit F-04). */
  @Post(':id/payments/:paymentId/void')
  @HttpCode(200)
  @RequirePermission('expenses.approve')
  @ApiData(ExpenseDto)
  voidPayment(
    @CurrentUser() user: AuthUser,
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() body: VoidExpensePaymentDto,
  ): Promise<ExpenseDto> {
    return this.actions.voidPayment(user, scope, id, paymentId, body.reason);
  }

  /**
   * DRAFT/REJECTED only. Never-submitted drafts are deleted (204 semantics, `data: null`);
   * drafts with approval history become CANCELLED and are returned.
   */
  @Delete(':id')
  @HttpCode(200)
  @RequirePermission('expenses.delete')
  @ApiData(ExpenseDto)
  remove(
    @CurrentUser() user: AuthUser,
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DeleteExpenseDto,
  ): Promise<ExpenseDto | null> {
    return this.removal.remove(user, scope, id, body.reason);
  }

  /** Voids an APPROVED bill before any payment (approver's call). */
  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermission('expenses.approve')
  @ApiData(ExpenseDto)
  cancel(
    @CurrentUser() user: AuthUser,
    @CurrentScope() scope: Scope,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CancelExpenseDto,
  ): Promise<ExpenseDto> {
    return this.removal.cancel(user, scope, id, body.reason);
  }
}
