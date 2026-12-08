import { Injectable, OnModuleInit } from '@nestjs/common';
import type { ApprovalRequest, Prisma } from '../../../generated/prisma/client';
import type { ApprovalHandler } from '../../../core/approvals/approval-handler';
import { ApprovalHandlerRegistry } from '../../../core/approvals/approval-handler.registry';
import {
  RegisterSubmitAction,
  type RegisterSubmitPayload,
} from '../register-submit.action';

export const LATE_REGISTER_ENTITY = 'AttendanceRegister';

/**
 * ATTENDANCE_CORRECTION of a whole register: a past day first submitted after
 * its lock. Approval submits (and locks) it; reject/return puts it back to DRAFT.
 */
@Injectable()
export class LateRegisterApprovalHandler
  implements ApprovalHandler, OnModuleInit
{
  readonly type = 'ATTENDANCE_CORRECTION' as const;
  readonly entityType = LATE_REGISTER_ENTITY;

  constructor(
    private readonly registry: ApprovalHandlerRegistry,
    private readonly submit: RegisterSubmitAction,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  async onApproved(
    request: ApprovalRequest,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const payload = request.payload as unknown as RegisterSubmitPayload;
    const decided = await tx.approvalStep.findFirst({
      where: { requestId: request.id, decidedById: { not: null } },
      orderBy: { order: 'desc' },
      select: { decidedById: true },
    });
    await this.submit.apply(
      payload,
      {
        performedById: decided?.decidedById ?? request.requestedById,
        onBehalfOfStaffId: payload.onBehalfOfStaffId,
      },
      tx,
    );
  }

  onRejected(
    request: ApprovalRequest,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const payload = request.payload as unknown as RegisterSubmitPayload;
    return this.submit.onDiscarded(payload, tx);
  }

  onReturned(
    request: ApprovalRequest,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    return this.onRejected(request, tx);
  }
}
