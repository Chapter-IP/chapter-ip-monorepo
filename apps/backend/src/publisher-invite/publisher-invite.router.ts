import { Ctx, Input, Mutation, Query, Router, UseMiddlewares } from 'nestjs-trpc'

import { AuthMiddleware } from '../common/auth/auth.middleware.js'
import type { TAppContextWithTokenPayload } from '../common/auth/auth.types.js'

import { PublisherInviteService } from './publisher-invite.service.js'
import {
  getPublisherInviteOutputSchema,
  getSentPublisherInvitesOutputSchema,
  publisherInviteIdInputSchema,
  publisherInviteOkOutputSchema,
  publisherInviteTokenInputSchema,
  sendPublisherInviteInputSchema,
  type TGetPublisherInviteOutput,
  type TGetSentPublisherInvitesOutput,
  type TPublisherInviteIdInput,
  type TPublisherInviteOkOutput,
  type TPublisherInviteTokenInput,
  type TSendPublisherInviteInput,
} from './publisher-invite.dto.js'

@Router({ alias: 'publisherInvites' })
export class PublisherInviteRouter {
  constructor(private readonly inviteService: PublisherInviteService) {}

  @UseMiddlewares(AuthMiddleware)
  @Mutation({ input: sendPublisherInviteInputSchema, output: publisherInviteOkOutputSchema })
  async sendInvite(
    @Ctx() ctx: TAppContextWithTokenPayload,
    @Input() input: TSendPublisherInviteInput,
  ): Promise<TPublisherInviteOkOutput> {
    await this.inviteService.send(ctx.authTokenPayload.sub, input.email, ctx.req.headers.origin)
    return { ok: true }
  }

  @UseMiddlewares(AuthMiddleware)
  @Query({ output: getSentPublisherInvitesOutputSchema })
  async getSentInvites(@Ctx() ctx: TAppContextWithTokenPayload): Promise<TGetSentPublisherInvitesOutput> {
    return await this.inviteService.listSent(ctx.authTokenPayload.sub)
  }

  @UseMiddlewares(AuthMiddleware)
  @Mutation({ input: publisherInviteIdInputSchema, output: publisherInviteOkOutputSchema })
  async resendInvite(
    @Ctx() ctx: TAppContextWithTokenPayload,
    @Input() input: TPublisherInviteIdInput,
  ): Promise<TPublisherInviteOkOutput> {
    await this.inviteService.resend(ctx.authTokenPayload.sub, input.id, ctx.req.headers.origin)
    return { ok: true }
  }

  @UseMiddlewares(AuthMiddleware)
  @Query({ input: publisherInviteTokenInputSchema, output: getPublisherInviteOutputSchema })
  async getInvite(
    @Ctx() ctx: TAppContextWithTokenPayload,
    @Input() input: TPublisherInviteTokenInput,
  ): Promise<TGetPublisherInviteOutput> {
    return await this.inviteService.get(input.token, ctx.authTokenPayload.sub)
  }

  @UseMiddlewares(AuthMiddleware)
  @Mutation({ input: publisherInviteTokenInputSchema, output: publisherInviteOkOutputSchema })
  async acceptInvite(
    @Ctx() ctx: TAppContextWithTokenPayload,
    @Input() input: TPublisherInviteTokenInput,
  ): Promise<TPublisherInviteOkOutput> {
    await this.inviteService.accept(input.token, ctx.authTokenPayload.sub)
    return { ok: true }
  }

  @UseMiddlewares(AuthMiddleware)
  @Mutation({ input: publisherInviteTokenInputSchema, output: publisherInviteOkOutputSchema })
  async declineInvite(
    @Ctx() ctx: TAppContextWithTokenPayload,
    @Input() input: TPublisherInviteTokenInput,
  ): Promise<TPublisherInviteOkOutput> {
    await this.inviteService.decline(input.token, ctx.authTokenPayload.sub)
    return { ok: true }
  }
}
