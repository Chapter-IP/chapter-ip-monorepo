import type { HydratedDocument } from 'mongoose'

import { createMongooseSchema, z } from '../common/mongoose/zod-mongoose.js'

export enum PublisherInviteStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
}

export const PublisherInviteSchemaDefinition = z.object({
  inviterSub: z.string(),
  inviteeSub: z.string(),
  email: z.string(),
  tokenHash: z.string(),
  status: z.enum(PublisherInviteStatus).default(PublisherInviteStatus.PENDING),
  expiresAt: z.date(),
  lastSentAt: z.date().optional(),
})
export type PublisherInvite = z.infer<typeof PublisherInviteSchemaDefinition> & {
  id: string
  createdAt: Date
  updatedAt: Date
}
export type TPublisherInviteDocument = HydratedDocument<PublisherInvite>
export const PublisherInviteModelName = 'PublisherInvite'
export const PublisherInviteSchema = createMongooseSchema(PublisherInviteSchemaDefinition, {
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
  collection: 'publisher_invites',
  toJSON: {
    virtuals: true,
  },
  toObject: {
    virtuals: true,
  },
})
PublisherInviteSchema.index({ tokenHash: 1 }, { unique: true })
PublisherInviteSchema.index({ inviterSub: 1, inviteeSub: 1, status: 1 })
