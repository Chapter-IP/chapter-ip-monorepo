import { Ctx, Input, Mutation, Query, Router, UseMiddlewares } from 'nestjs-trpc'

import { AuthMiddleware } from '../../common/auth/auth.middleware.js'
import type { TAppContextWithTokenPayload } from '../../common/auth/auth.types.js'
import { UsePublisherApiKey, type TAppContextWithApiKey } from './publisher-api-key.decorator.js'
import {
  apiKeyIdentitySchema,
  apiKeyMetadataSchema,
  issueApiKeyInputSchema,
  issueApiKeyOutputSchema,
  listApiKeysInputSchema,
  listApiKeysOutputSchema,
  revokeApiKeyInputSchema,
  type TApiKeyIdentity,
  type TApiKeyMetadata,
  type TIssueApiKeyInput,
  type TIssueApiKeyOutput,
  type TListApiKeysInput,
  type TListApiKeysOutput,
} from './publisher-api-key.dto.js'
import { PublisherApiKeyService } from './publisher-api-key.service.js'

@Router({ alias: 'publisherApiKeys' })
export class PublisherApiKeyRouter {
  constructor(private readonly keys: PublisherApiKeyService) {}

  @UseMiddlewares(AuthMiddleware)
  @Mutation({ input: issueApiKeyInputSchema, output: issueApiKeyOutputSchema })
  issue(@Ctx() ctx: TAppContextWithTokenPayload, @Input() input: TIssueApiKeyInput): Promise<TIssueApiKeyOutput> {
    return this.keys.issue(ctx.authTokenPayload.sub, input)
  }

  @UseMiddlewares(AuthMiddleware)
  @Query({ input: listApiKeysInputSchema, output: listApiKeysOutputSchema })
  list(@Ctx() ctx: TAppContextWithTokenPayload, @Input() input: TListApiKeysInput): Promise<TListApiKeysOutput> {
    return this.keys.list(ctx.authTokenPayload.sub, input)
  }

  @UseMiddlewares(AuthMiddleware)
  @Mutation({ input: revokeApiKeyInputSchema, output: apiKeyMetadataSchema })
  revoke(@Ctx() ctx: TAppContextWithTokenPayload, @Input('id') id: string): Promise<TApiKeyMetadata> {
    return this.keys.revoke(ctx.authTokenPayload.sub, id)
  }

  @UsePublisherApiKey()
  @Query({ output: apiKeyIdentitySchema })
  verify(@Ctx() ctx: TAppContextWithApiKey): TApiKeyIdentity {
    return ctx.apiKeyIdentity
  }
}
