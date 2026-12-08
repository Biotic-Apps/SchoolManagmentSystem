import { Module } from '@nestjs/common';
import { AbsenceNotifier } from './absence-notifier';
import { AttendanceSummaryService } from './attendance-summary.service';
import { CorrectionApprovalHandler } from './corrections/correction-approval.handler';
import { CorrectionService } from './corrections/correction.service';
import { LateRegisterApprovalHandler } from './corrections/late-register-approval.handler';
import { AttendanceLockProcessor } from './jobs/attendance-lock.processor';
import { QrScanController } from './qr/qr-scan.controller';
import { QrScanService } from './qr/qr-scan.service';
import { RegisterAccessService } from './register-access.service';
import { RegisterLockPolicy } from './register-lock';
import { RegisterSubmitAction } from './register-submit.action';
import { RegisterViewService } from './register-view.service';
import { RegisterWriter } from './register-writer';
import { RegistersController } from './registers.controller';
import { RegistersRepository } from './registers.repository';
import { RegistersService } from './registers.service';
import { StudentAttendanceService } from './student-attendance.service';

@Module({
  controllers: [RegistersController, QrScanController],
  providers: [
    RegistersRepository,
    RegisterAccessService,
    RegisterLockPolicy,
    RegisterViewService,
    RegisterWriter,
    AbsenceNotifier,
    RegisterSubmitAction,
    RegistersService,
    CorrectionService,
    CorrectionApprovalHandler,
    LateRegisterApprovalHandler,
    StudentAttendanceService,
    AttendanceSummaryService,
    AttendanceLockProcessor,
    QrScanService,
  ],
  exports: [AttendanceSummaryService],
})
export class AttendanceModule {}
