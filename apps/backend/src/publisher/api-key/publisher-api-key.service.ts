import { createHash, randomBytes } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { TRPCError } from '@trpc/server'
import { DateTime } from 'luxon'
import type { HydratedDocument, Model } from 'mongoose'

import { PublisherService } from '../publisher.service.js'
import type { TApiKeyIdentity, TIssueApiKeyInput, TListApiKeysInput } from './publisher-api-key.dto.js'
import { PublisherApiKeyModelName, type PublisherApiKey } from './publisher-api-key.schema.js'

function digestKey(key: string) {
  return createHash('sha256').update(key).digest('hex')
}

function purgeDate(end: Date) {
  return DateTime.fromJSDate(end, { zone: 'utc' }).plus({ months: 6 }).toJSDate()
}

function metadata(key: HydratedDocument<PublisherApiKey>) {
  return {
    id: key._id.toString(),
    name: key.name,
    createdAt: key.createdAt,
    expiresAt: key.expiresAt ?? null,
    revokedAt: key.revokedAt ?? null,
  }
}

@Injectable()
export class PublisherApiKeyService {
  constructor(
    @InjectModel(PublisherApiKeyModelName) private readonly keys: Model<PublisherApiKey>,
    private readonly publishers: PublisherService,
  ) {}

  private async publisherId(sub: string) {
    if (typeof sub !== 'string' || !sub) throw new TRPCError({ code: 'UNAUTHORIZED' })
    const publisher = await this.publishers.getModel().exists({ sub })
    if (!publisher) throw new TRPCError({ code: 'FORBIDDEN', message: 'Publisher account required' })
    return publisher._id
  }

  async issue(sub: string, { name, ttlSeconds }: TIssueApiKeyInput) {
    const publisherId = await this.publisherId(sub)
    const expiresAt = ttlSeconds === null ? null : new Date(Date.now() + ttlSeconds * 1000)
    const purgeAt = expiresAt && purgeDate(expiresAt)
    const apiKey = 'cip_' + randomBytes(32).toString('base64url')
    const key = await this.keys.create({
      publisherId,
      name,
      digest: digestKey(apiKey),
      expiresAt,
      ...(purgeAt && { purgeAt }),
    })
    return { ...metadata(key), apiKey }
  }

  async list(sub: string, { cursor, limit }: TListApiKeysInput) {
    const publisherId = await this.publisherId(sub)
    const keys = await this.keys
      .find({ publisherId, ...(cursor && { _id: { $lt: cursor } }) })
      .sort({ _id: -1 })
      .limit(limit + 1)
    const items = keys.slice(0, limit).map(metadata)
    return { items, nextCursor: keys.length > limit ? items[limit - 1].id : null }
  }

  async revoke(sub: string, id: string) {
    const publisherId = await this.publisherId(sub)
    const now = new Date()
    // Keep the earliest end of validity, even on retry or when the key already expired.
    const key = await this.keys.findOneAndUpdate(
      { _id: id, publisherId },
      { $min: { revokedAt: now, purgeAt: purgeDate(now) } },
      { returnDocument: 'after' },
    )
    if (!key) throw new TRPCError({ code: 'NOT_FOUND', message: 'API key not found' })
    return metadata(key)
  }

  async authenticate(apiKey: string | string[] | undefined): Promise<TApiKeyIdentity> {
    if (typeof apiKey !== 'string' || !/^cip_[\w-]{43}$/.test(apiKey)) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid API key' })
    }
    const key = await this.keys.findOne(
      {
        digest: digestKey(apiKey),
        revokedAt: null,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      },
      'publisherId',
    )
    if (!key) throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid API key' })
    return { publisherId: key.publisherId.toString(), apiKeyId: key._id.toString() }
  }
}
