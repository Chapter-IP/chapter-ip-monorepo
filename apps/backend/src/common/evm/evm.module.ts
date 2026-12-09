import { Module } from '@nestjs/common'
import { CommonClientModule } from '../client/client.module.js'

import { CommonEvmService } from './evm.service.js'

@Module({
  imports: [CommonClientModule],
  controllers: [],
  providers: [CommonEvmService],
  exports: [CommonEvmService],
})
export class CommonEvmModule {}
