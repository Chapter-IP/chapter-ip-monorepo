import { Module } from '@nestjs/common'

import { CommonMessagingService } from './messaging.service.js'

@Module({
  providers: [CommonMessagingService],
  exports: [CommonMessagingService],
})
export class CommonMessagingModule {}
