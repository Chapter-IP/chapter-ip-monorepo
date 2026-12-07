import { Module } from '@nestjs/common'
import { MongooseModule } from '@nestjs/mongoose'

import { PublisherModule } from '../publisher/publisher.module.js'

import { PublisherInviteModelName, PublisherInviteSchema } from './publisher-invite.schema.js'
import { PublisherInviteService } from './publisher-invite.service.js'
import { PublisherInviteRouter } from './publisher-invite.router.js'

@Module({
  imports: [
    PublisherModule,
    MongooseModule.forFeature([{ name: PublisherInviteModelName, schema: PublisherInviteSchema }]),
  ],
  providers: [PublisherInviteService, PublisherInviteRouter],
})
export class PublisherInviteModule {}
