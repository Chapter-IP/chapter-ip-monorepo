import { Injectable } from '@nestjs/common'
import { UseMiddlewares, type MiddlewareOptions, type TRPCMiddleware } from 'nestjs-trpc'

import type { TAppContext } from '../../app.context.js'
import type { TApiKeyIdentity } from './publisher-api-key.dto.js'
import { PublisherApiKeyService } from './publisher-api-key.service.js'

export type TAppContextWithApiKey = TAppContext & { apiKeyIdentity: TApiKeyIdentity }

@Injectable()
export class PublisherApiKeyMiddleware implements TRPCMiddleware {
  constructor(private readonly keys: PublisherApiKeyService) {}

  async use(opts: MiddlewareOptions) {
    const ctx = opts.ctx as TAppContext
    const key = ctx.req.headers['x-chapterip-api-key']
    const apiKeyIdentity = await this.keys.authenticate(`${key}`)
    return opts.next({ ctx: { ...ctx, apiKeyIdentity } })
  }
}

export function UsePublisherApiKey() {
  return UseMiddlewares(PublisherApiKeyMiddleware)
}
