import { Injectable } from '@nestjs/common';
import { notFound } from '../../../core/common/errors/errors';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { SchoolPeopleService } from '../../school-day/school-people.service';
import type {
  PurchaseOrderDto,
  PurchaseRequestDto,
} from '../dto/purchasing.dto';
import {
  ORDER_INCLUDE,
  REQUEST_INCLUDE,
  toOrderDto,
  toRequestDto,
  type ItemInfo,
  type OrderBilling,
  type OrderRow,
  type RequestRow,
} from './purchasing.mapper';

interface PoBillRow {
  id: string;
  purchaseOrderId: string | null;
  amountMinor: bigint;
}

/** Latest live bill id and the amount billed so far for one order. */
export function billedOf(
  bills: readonly PoBillRow[],
  orderId: string | undefined,
): OrderBilling {
  const own = bills.filter((b) => b.purchaseOrderId === orderId);
  return {
    expenseId: own[0]?.id ?? null,
    billedMinor: own.reduce((sum, b) => sum + b.amountMinor, 0n),
  };
}

/** Loads purchase requests/orders (scope-checked) with item names. */
@Injectable()
export class PurchasingViews {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: SchoolPeopleService,
  ) {}

  async findRequest(scope: Scope, id: string): Promise<RequestRow> {
    const row = await this.prisma.purchaseRequest.findUnique({
      where: { id },
      include: REQUEST_INCLUDE,
    });
    if (!row) throw notFound('Purchase request');
    scope.assertManageBranch({ id: row.branchId, schoolId: row.schoolId });
    return row;
  }

  async findOrder(scope: Scope, id: string): Promise<OrderRow> {
    const row = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: ORDER_INCLUDE,
    });
    if (!row) throw notFound('Purchase order');
    scope.assertManageBranch({ id: row.branchId, schoolId: row.schoolId });
    return row;
  }

  async requests(rows: RequestRow[]): Promise<PurchaseRequestDto[]> {
    const items = await this.items(
      rows.flatMap((r) => r.order?.lines.map((l) => l.itemId) ?? []),
    );
    const names = await this.people.names(rows.map((r) => r.requestedById));
    const bills = await this.bills(
      rows.flatMap((r) => (r.order ? [r.order.id] : [])),
    );
    return rows.map((row) =>
      toRequestDto(row, items, names, billedOf(bills, row.order?.id)),
    );
  }

  async request(row: RequestRow): Promise<PurchaseRequestDto> {
    return (await this.requests([row]))[0];
  }

  async orders(rows: OrderRow[]): Promise<PurchaseOrderDto[]> {
    const items = await this.items(
      rows.flatMap((r) => r.lines.map((l) => l.itemId)),
    );
    const bills = await this.bills(rows.map((r) => r.id));
    return rows.map((row) => toOrderDto(row, items, billedOf(bills, row.id)));
  }

  async orderById(id: string): Promise<PurchaseOrderDto> {
    const row = await this.prisma.purchaseOrder.findUniqueOrThrow({
      where: { id },
      include: ORDER_INCLUDE,
    });
    return (await this.orders([row]))[0];
  }

  /** Live (not cancelled) bills of the orders, newest first (audit F-09). */
  private async bills(orderIds: string[]): Promise<PoBillRow[]> {
    if (orderIds.length === 0) return [];
    return this.prisma.expense.findMany({
      where: {
        purchaseOrderId: { in: orderIds },
        status: { not: 'CANCELLED' },
      },
      select: { id: true, purchaseOrderId: true, amountMinor: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async items(ids: string[]): Promise<Map<string, ItemInfo>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.inventoryItem.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, sku: true, name: true, unit: true },
    });
    return new Map(rows.map((r) => [r.id, r]));
  }
}
