import { createHash, randomBytes } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectModel } from '@nestjs/mongoose'
import { TRPCError } from '@trpc/server'
import { isValidObjectId, Model } from 'mongoose'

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
import type { TGetPublisherInviteOutput, TGetSentPublisherInvitesOutput } from './publisher-invite.dto.js'
import { buildPublisherInviteEmail } from './publisher-invite.email.js'

const RESEND_COOLDOWN_MS = 15 * 60 * 1000

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

const requireOrigin = (origin: string | undefined): string => {
  if (!origin) {
    throw new TRPCError({ message: 'Cannot build the invite link: request has no origin', code: 'BAD_REQUEST' })
  }
  return origin
}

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
    const linkOrigin = requireOrigin(origin)
    const inviter = await this.getInviter(inviterSub)

    const inviteeSub = await this.clientService.findOrCreateAccountByEmail(email)
    if (inviteeSub === inviterSub) {
      throw new TRPCError({ message: 'You cannot invite yourself', code: 'BAD_REQUEST' })
    }
    if (await this.publisherService.isTrustedPerson(inviteeSub, inviterSub)) {
      throw new TRPCError({ message: 'This user already lets you publish on their behalf', code: 'CONFLICT' })
    }

    const pairFilter = { inviterSub, inviteeSub, status: PublisherInviteStatus.PENDING }
    const previous = await this.inviteModel.findOne(pairFilter)
    if (previous) this.assertCanResend(previous)

    const token = this.newToken()
    await this.inviteModel.deleteMany(pairFilter)
    await this.inviteModel.create({
      inviterSub,
      inviteeSub,
      email,
      tokenHash: hashToken(token),
      expiresAt: this.newExpiresAt(),
      lastSentAt: new Date(),
    })

    await this.sendInviteEmail(email, inviter.title, linkOrigin, token)
  }

  async listSent(inviterSub: string): Promise<TGetSentPublisherInvitesOutput> {
    const invites = await this.inviteModel
      .find({ inviterSub, status: PublisherInviteStatus.PENDING })
      .sort({ createdAt: -1 })
    return invites.map((invite) => ({
      id: invite.id as string,
      email: invite.email,
      expired: this.isExpired(invite),
      resendInMs: this.resendInMs(invite),
    }))
  }

  async resend(inviterSub: string, inviteId: string, origin: string | undefined): Promise<void> {
    const linkOrigin = requireOrigin(origin)
    const inviter = await this.getInviter(inviterSub)

    const invite = isValidObjectId(inviteId)
      ? await this.inviteModel.findOne({ _id: inviteId, inviterSub, status: PublisherInviteStatus.PENDING })
      : null
    if (!invite) {
      throw new TRPCError({ message: 'Invite not found', code: 'NOT_FOUND' })
    }
    this.assertCanResend(invite)
    if (await this.publisherService.isTrustedPerson(invite.inviteeSub, inviterSub)) {
      throw new TRPCError({ message: 'This user already lets you publish on their behalf', code: 'CONFLICT' })
    }

    const token = this.newToken()
    invite.tokenHash = hashToken(token)
    invite.expiresAt = this.newExpiresAt()
    invite.lastSentAt = new Date()
    await invite.save()

    await this.sendInviteEmail(invite.email, inviter.title, linkOrigin, token)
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

  private async getInviter(inviterSub: string) {
    const inviter = await this.publisherService.getModel().findOne({ sub: inviterSub })
    if (!inviter) {
      throw new TRPCError({ message: 'Set up your publisher profile before inviting', code: 'BAD_REQUEST' })
    }
    return inviter
  }

  private newToken(): string {
    return randomBytes(32).toString('base64url')
  }

  private newExpiresAt(): Date {
    const activeHours = this.configService.getOrThrow<number>('publisherInvite.activeHours')
    return new Date(Date.now() + activeHours * 60 * 60 * 1000)
  }

  private async sendInviteEmail(to: string, inviterTitle: string, origin: string, token: string): Promise<void> {
    await this.messagingService.sendEmail(
      buildPublisherInviteEmail({ to, inviterTitle, acceptUrl: `${origin}/authed/invites/${token}` }),
    )
  }

  private resendInMs(invite: Pick<PublisherInvite, 'lastSentAt' | 'createdAt'>): number {
    const lastSentAt = invite.lastSentAt ?? invite.createdAt
    return Math.max(0, lastSentAt.getTime() + RESEND_COOLDOWN_MS - Date.now())
  }

  private assertCanResend(invite: Pick<PublisherInvite, 'lastSentAt' | 'createdAt'>): void {
    const waitMs = this.resendInMs(invite)
    if (waitMs > 0) {
      const minutes = Math.ceil(waitMs / 60_000)
      throw new TRPCError({
        message: `An invite was just sent to this email. You can resend it in ${minutes} min.`,
        code: 'TOO_MANY_REQUESTS',
      })
    }
  }

  private isExpired(invite: Pick<PublisherInvite, 'expiresAt'>): boolean {
    return invite.expiresAt.getTime() < Date.now()
  }
}
