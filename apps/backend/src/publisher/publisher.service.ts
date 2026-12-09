import { Injectable } from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model, type QueryFilter } from 'mongoose'

import { CommonModelService } from '../common/model/model.service.js'
import type { TBuiltPaginationOptions } from '../common/model/model.dto.js'

import { PublisherModelName, type Publisher } from './publisher.schema.js'
import type { TFindPublishersInput } from './publisher.dto.js'

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

@Injectable()
export class PublisherService extends CommonModelService<Publisher> {
  constructor(@InjectModel(PublisherModelName) private publisherModel: Model<Publisher>) {
    super(publisherModel)
  }

  buildPaginationOptions(opts: TFindPublishersInput): TBuiltPaginationOptions {
    const result = super.buildPaginationOptions(opts)
    result.query = {
      ...result.query,
      ...(opts.title && { title: { $regex: escapeRegex(opts.title), $options: 'i' } }),
      ...(opts.sub && { sub: opts.sub }),
      ...(opts.addresses?.length && {
        evmAddress: { $in: opts.addresses.map((a) => a.toLowerCase()) },
      }),
    }
    return result
  }

  async isTrustedPerson(ownerSub: string, actorSub: string): Promise<boolean> {
    if (ownerSub === actorSub) return false
    const owner = await this.publisherModel.exists({ sub: ownerSub, trustedPersonIds: actorSub })
    return owner != null
  }

  async findBySubs(subs: string[]) {
    if (!subs.length) return []
    return this.findSortedByTitle({ sub: { $in: subs } })
  }

  async findTrustingPublishers(actorSub: string) {
    return this.findSortedByTitle({ trustedPersonIds: actorSub })
  }

  private async findSortedByTitle(filter: QueryFilter<Publisher>) {
    const docs = await this.publisherModel.find(filter).sort({ title: 1 })
    return docs.map((doc) => doc.toJSON())
  }

  async getFiatBalance(sub: string): Promise<{ available: number; pending: number }> {
    const publisher = await this.publisherModel.findOne({ sub })
    return {
      available: publisher?.fiatBalance?.available ?? 0,
      pending: publisher?.fiatBalance?.pending ?? 0,
    }
  }

  async incrementFiatAvailable(sub: string, amount: number): Promise<Publisher | null> {
    return await this.publisherModel.findOneAndUpdate(
      { sub },
      { $inc: { 'fiatBalance.available': amount } },
      { returnDocument: 'after' },
    )
  }

  async lockFiatAvailable(sub: string, amount: number): Promise<Publisher | null> {
    return await this.publisherModel.findOneAndUpdate(
      { sub, 'fiatBalance.available': { $gte: amount } } as Record<string, unknown>,
      { $inc: { 'fiatBalance.available': -amount, 'fiatBalance.pending': amount } },
      { returnDocument: 'after' },
    )
  }

  async unlockFiatPending(sub: string, amount: number): Promise<Publisher | null> {
    return await this.publisherModel.findOneAndUpdate(
      { sub, 'fiatBalance.pending': { $gte: amount } } as Record<string, unknown>,
      { $inc: { 'fiatBalance.available': amount, 'fiatBalance.pending': -amount } },
      { returnDocument: 'after' },
    )
  }

  async settleFiatPending(sub: string, amount: number): Promise<Publisher | null> {
    return await this.publisherModel.findOneAndUpdate(
      { sub, 'fiatBalance.pending': { $gte: amount } } as Record<string, unknown>,
      { $inc: { 'fiatBalance.pending': -amount } },
      { returnDocument: 'after' },
    )
  }
}
