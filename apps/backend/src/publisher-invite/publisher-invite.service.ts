import { createHash, randomBytes } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectModel } from '@nestjs/mongoose'
import { TRPCError } from '@trpc/server'
import { Model } from 'mongoose'

import { CommonClientService } from '../common/client/client.service.js'
import { CommonEvmService } from '../common/evm/evm.service.js'
import { CommonMessagingService } from '../common/messaging/messaging.service.js'
import { PublisherService } from '../publisher/publisher.service.js'

import {
  PublisherInviteModelName,
  PublisherInviteStatus,
  type PublisherInvite,
  type TPublisherInviteDocument,
} from './publisher-invite.schema.js'
import type { TGetPublisherInviteOutput } from './publisher-invite.dto.js'
import { buildPublisherInviteEmail } from './publisher-invite.email.js'

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

@Injectable()
export class PublisherInviteService {
  constructor(
    @InjectModel(PublisherInviteModelName) private readonly inviteModel: Model<PublisherInvite>,
    private readonly configService: ConfigService,
    private readonly clientService: CommonClientService,
    private readonly evmService: CommonEvmService,
    private readonly messagingService: CommonMessagingService,
    private readonly publisherService: PublisherService,
  ) {}

  async send(inviterSub: string, email: string, origin: string | undefined): Promise<void> {
    const appUrl = await this.resolveAppUrl(origin)

    const inviter = await this.publisherService.getModel().findOne({ sub: inviterSub })
    if (!inviter) {
      throw new TRPCError({ message: 'Set up your publisher profile before inviting', code: 'BAD_REQUEST' })
    }

    const inviteeSub = await this.clientService.findOrCreateAccountByEmail(email)
    if (inviteeSub === inviterSub) {
      throw new TRPCError({ message: 'You cannot invite yourself', code: 'BAD_REQUEST' })
    }
    if (await this.publisherService.isTrustedPerson(inviteeSub, inviterSub)) {
      throw new TRPCError({ message: 'This user already lets you publish on their behalf', code: 'CONFLICT' })
    }

    const token = randomBytes(32).toString('base64url')
    const activeHours = this.configService.getOrThrow<number>('publisherInvite.activeHours')
    await this.inviteModel.deleteMany({ inviterSub, inviteeSub, status: PublisherInviteStatus.PENDING })
    await this.inviteModel.create({
      inviterSub,
      inviteeSub,
      email,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + activeHours * 60 * 60 * 1000),
    })

    await this.messagingService.sendEmail(
      buildPublisherInviteEmail({
        to: email,
        inviterTitle: inviter.title,
        acceptUrl: `${appUrl}/authed/invites/${token}`,
      }),
    )
  }

  async get(token: string, currentSub: string): Promise<TGetPublisherInviteOutput> {
    const invite = await this.findByToken(token)
    const inviter = await this.publisherService.getModel().findOne({ sub: invite.inviterSub })
    return {
      email: invite.email,
      status: invite.status,
      expired: this.isExpired(invite),
      isForCurrentUser: invite.inviteeSub === currentSub,
      inviter: {
        title: inviter?.title ?? 'A publisher',
        ...(inviter?.avatarUrl && { avatarUrl: inviter.avatarUrl }),
      },
    }
  }

  async accept(token: string, currentSub: string): Promise<void> {
    const invite = await this.findAnswerableInvite(token, currentSub)

    const invitee = await this.publisherService.getModel().findOne({ sub: currentSub })
    if (invitee) {
      await invitee.updateOne({ $addToSet: { trustedPersonIds: invite.inviterSub } })
    } else {
      await this.publisherService.getModel().create({
        sub: currentSub,
        title: invite.email.split('@')[0] || invite.email,
        evmAddress: await this.evmService.getUserEvmAddressBySub(currentSub),
        trustedPersonIds: [invite.inviterSub],
      })
    }

    invite.status = PublisherInviteStatus.ACCEPTED
    await invite.save()
  }

  async decline(token: string, currentSub: string): Promise<void> {
    const invite = await this.findAnswerableInvite(token, currentSub)
    invite.status = PublisherInviteStatus.DECLINED
    await invite.save()
  }

  private async resolveAppUrl(origin: string | undefined): Promise<string> {
    const client = await this.clientService.getActiveClient()
    const allowedOrigins = new Set(
      client.callback_uris.flatMap((uri) => (URL.canParse(uri) ? [new URL(uri).origin] : [])),
    )
    if (!origin || !allowedOrigins.has(origin)) {
      throw new TRPCError({ message: 'Invites can only be sent from the Chapter IP admin app', code: 'BAD_REQUEST' })
    }
    return origin
  }

  private async findByToken(token: string): Promise<TPublisherInviteDocument> {
    const invite = await this.inviteModel.findOne({ tokenHash: hashToken(token) })
    if (!invite) {
      throw new TRPCError({ message: 'Invite not found', code: 'NOT_FOUND' })
    }
    return invite
  }

  private async findAnswerableInvite(token: string, currentSub: string): Promise<TPublisherInviteDocument> {
    const invite = await this.findByToken(token)
    if (invite.inviteeSub !== currentSub) {
      throw new TRPCError({
        message: `This invite was sent to ${invite.email}. Sign in with that email to answer it.`,
        code: 'FORBIDDEN',
      })
    }
    if (invite.status !== PublisherInviteStatus.PENDING) {
      throw new TRPCError({ message: `This invite was already ${invite.status}`, code: 'BAD_REQUEST' })
    }
    if (this.isExpired(invite)) {
      throw new TRPCError({
        message: 'This invite has expired. Ask the publisher to send a new one.',
        code: 'BAD_REQUEST',
      })
    }
    return invite
  }

  private isExpired(invite: Pick<PublisherInvite, 'expiresAt'>): boolean {
    return invite.expiresAt.getTime() < Date.now()
  }
}
