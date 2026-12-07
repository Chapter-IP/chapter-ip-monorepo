import { Schema, type InferSchemaType } from 'mongoose'

export const PublisherApiKeyModelName = 'PublisherApiKey'
export const PublisherApiKeySchema = new Schema(
  {
    publisherId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    digest: { type: String, required: true, select: false },
    expiresAt: { type: Date, default: null },
    revokedAt: Date,
    purgeAt: Date,
  },
  { collection: 'publisher_api_keys', timestamps: { createdAt: true, updatedAt: false } },
)

PublisherApiKeySchema.index({ digest: 1 }, { unique: true })
PublisherApiKeySchema.index({ publisherId: 1, _id: -1 })
PublisherApiKeySchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 })

export type PublisherApiKey = InferSchemaType<typeof PublisherApiKeySchema>
