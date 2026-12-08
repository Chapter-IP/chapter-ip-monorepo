import { Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common'
import { TRPCError } from '@trpc/server'
import type { Request } from 'express'

import type { TApiKeyIdentity } from './publisher-api-key.dto.js'
import { PublisherApiKeyService } from './publisher-api-key.service.js'

export type PublisherApiKeyRequest = Request & { apiKeyIdentity: TApiKeyIdentity }

@Injectable()
export class PublisherApiKeyGuard implements CanActivate {
  constructor(private readonly keys: PublisherApiKeyService) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<PublisherApiKeyRequest>()
    const key = req.headers['x-chapterip-api-key']
    if (typeof key !== 'string' || !key) throw new UnauthorizedException('Publisher API key required')
    try {
      req.apiKeyIdentity = await this.keys.authenticate(key)
    } catch (error) {
      if (error instanceof TRPCError && error.code === 'UNAUTHORIZED')
        throw new UnauthorizedException('Invalid API key')
      throw error
    }
    return true
  }
}
