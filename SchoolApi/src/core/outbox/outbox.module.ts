import { Global, Module } from '@nestjs/common';
import { SequenceService } from '../sequences/sequence.service';
import { OutboxSweepProcessor } from './outbox-sweep.processor';
import { RetentionProcessor } from './retention.processor';
import { OutboxService } from './outbox.service';

/** Transaction helpers shared by modules: outbox and numbered sequences. */
@Global()
@Module({
  providers: [
    OutboxService,
    OutboxSweepProcessor,
    RetentionProcessor,
    SequenceService,
  ],
  exports: [OutboxService, SequenceService],
})
export class OutboxModule {}
