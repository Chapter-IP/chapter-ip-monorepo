import { Module } from '@nestjs/common'
import { MongooseModule } from '@nestjs/mongoose'

import { PublisherService } from './publisher.service.js'
import { PublisherRouter } from './publisher.router.js'
import { PublisherModelName, PublisherSchema } from './publisher.schema.js'
import { PublisherApiKeyMiddleware } from './api-key/publisher-api-key.decorator.js'
import { PublisherApiKeyRouter } from './api-key/publisher-api-key.router.js'
import { PublisherApiKeyModelName, PublisherApiKeySchema } from './api-key/publisher-api-key.schema.js'
import { PublisherApiKeyGuard } from './api-key/publisher-api-key.guard.js'
import { PublisherApiKeyService } from './api-key/publisher-api-key.service.js'

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PublisherModelName, schema: PublisherSchema },
      { name: PublisherApiKeyModelName, schema: PublisherApiKeySchema },
    ]),
  ],
  controllers: [],
  providers: [
    PublisherService,
    PublisherRouter,
    PublisherApiKeyService,
    PublisherApiKeyGuard,
    PublisherApiKeyMiddleware,
    PublisherApiKeyRouter,
  ],
  exports: [PublisherService, PublisherApiKeyMiddleware, PublisherApiKeyService, PublisherApiKeyGuard],
})
export class PublisherModule {}
