import { Global, Module } from '@nestjs/common';
import { ApprovalRouting } from './approval-routing';
import { InvoiceLedgerService } from './invoice-ledger.service';
import { InvoiceSettlementService } from './invoice-settlement.service';
import { LeaverInvoicesService } from './leaver-invoices.service';
import { LedgerService } from './ledger.service';
import { FinanceSettingsController } from './settings/finance-settings.controller';
import { FinanceSettingsService } from './settings/finance-settings.service';

/** Money primitives shared by fees, payments, sales and payroll (Phase 4). */
@Global()
@Module({
  controllers: [FinanceSettingsController],
  providers: [
    FinanceSettingsService,
    LeaverInvoicesService,
    LedgerService,
    InvoiceSettlementService,
    InvoiceLedgerService,
    ApprovalRouting,
  ],
  exports: [
    FinanceSettingsService,
    LeaverInvoicesService,
    LedgerService,
    InvoiceSettlementService,
    InvoiceLedgerService,
    ApprovalRouting,
  ],
})
export class FinanceCoreModule {}
