import { createHash } from 'node:crypto'

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConfigService } from '@nestjs/config'
import type { Model } from 'mongoose'

import type { CommonClientService } from '../common/client/client.service.js'
import type { CommonEvmService } from '../common/evm/evm.service.js'
import type { CommonMessagingService, TEmail } from '../common/messaging/messaging.service.js'
import type { PublisherService } from '../publisher/publisher.service.js'
import { PublisherInviteService } from './publisher-invite.service.js'
import { PublisherInviteStatus, type PublisherInvite } from './publisher-invite.schema.js'

const INVITER = 'inviter-sub'
const INVITEE = 'invitee-sub'
const EMAIL = 'invitee@example.com'
const TOKEN = 'invite-token'
const ORIGIN = 'https://admin.test'
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const INVITE_ID = '665f1c2b9d3e4a0012345678'

const hash = (token: string) => createHash('sha256').update(token).digest('hex')

const inviteModel = { findOne: vi.fn(), find: vi.fn(), create: vi.fn(), deleteMany: vi.fn() }
const publisherModel = { findOne: vi.fn(), create: vi.fn() }
const publishers = { getModel: () => publisherModel, isTrustedPerson: vi.fn() }
const accounts = { findOrCreateAccountByEmail: vi.fn() }
const evm = { getUserEvmAddressBySub: vi.fn() }
const messaging = { sendEmail: vi.fn() }
const config = { getOrThrow: (key: string) => ({ 'publisherInvite.activeHours': 24 })[key] }

const service = new PublisherInviteService(
  inviteModel as unknown as Model<PublisherInvite>,
  config as unknown as ConfigService,
  accounts as unknown as CommonClientService,
  evm as unknown as CommonEvmService,
  messaging as unknown as CommonMessagingService,
  publishers as unknown as PublisherService,
)

const givenInvite = (overrides: Partial<PublisherInvite> = {}) => {
  const invite = {
    inviterSub: INVITER,
    inviteeSub: INVITEE,
    email: EMAIL,
    status: PublisherInviteStatus.PENDING,
    expiresAt: new Date(Date.now() + HOUR),
    createdAt: new Date(Date.now() - HOUR),
    lastSentAt: new Date(Date.now() - HOUR),
    save: vi.fn(),
    ...overrides,
  }
  inviteModel.findOne.mockResolvedValue(invite)
  return invite
}

const sentEmail = () => messaging.sendEmail.mock.calls[0]![0] as TEmail

beforeEach(() => {
  vi.clearAllMocks()
  inviteModel.findOne.mockResolvedValue(null)
  publisherModel.findOne.mockImplementation(({ sub }: { sub: string }) =>
    Promise.resolve(sub === INVITER ? { sub: INVITER, title: 'Inviter <Studio>' } : null),
  )
  publishers.isTrustedPerson.mockResolvedValue(false)
  accounts.findOrCreateAccountByEmail.mockResolvedValue(INVITEE)
  evm.getUserEvmAddressBySub.mockResolvedValue('0xinvitee')
})

describe('send', () => {
  it('stores a hashed token and emails the accept link', async () => {
    await service.send(INVITER, EMAIL, ORIGIN)

    const stored = inviteModel.create.mock.calls[0]![0] as PublisherInvite
    const token = /\/authed\/invites\/([\w-]+)/.exec(sentEmail().text)![1]!
    expect(stored).toMatchObject({ inviterSub: INVITER, inviteeSub: INVITEE, email: EMAIL })
    expect(stored.tokenHash).toBe(hash(token))
    expect(stored.expiresAt.getTime()).toBeGreaterThan(Date.now() + 23 * HOUR)
    expect(sentEmail()).toMatchObject({ to: EMAIL })
    expect(sentEmail().text).toContain(`${ORIGIN}/authed/invites/${token}`)
  })

  it('escapes the inviter title in the HTML body', async () => {
    await service.send(INVITER, EMAIL, ORIGIN)

    expect(sentEmail().html).toContain('Inviter &#60;Studio&#62;')
    expect(sentEmail().html).not.toContain('<Studio>')
  })

  it('replaces an earlier pending invite for the same pair', async () => {
    await service.send(INVITER, EMAIL, ORIGIN)

    expect(inviteModel.deleteMany).toHaveBeenCalledWith({
      inviterSub: INVITER,
      inviteeSub: INVITEE,
      status: PublisherInviteStatus.PENDING,
    })
    expect(inviteModel.deleteMany).toHaveBeenCalledBefore(inviteModel.create)
  })

  it('rejects sending again to the same email within 15 minutes', async () => {
    givenInvite({ lastSentAt: new Date(Date.now() - 5 * MINUTE) })

    const act = () => service.send(INVITER, EMAIL, ORIGIN)

    await expect(act()).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' })
    expect(inviteModel.create).not.toHaveBeenCalled()
    expect(messaging.sendEmail).not.toHaveBeenCalled()
  })

  it('sends again once the earlier invite is 15 minutes old', async () => {
    givenInvite({ lastSentAt: new Date(Date.now() - 16 * MINUTE) })

    await service.send(INVITER, EMAIL, ORIGIN)

    expect(inviteModel.create).toHaveBeenCalled()
    expect(messaging.sendEmail).toHaveBeenCalled()
  })

  it('rejects a request without an origin', async () => {
    const act = () => service.send(INVITER, EMAIL, undefined)

    await expect(act()).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    expect(inviteModel.create).not.toHaveBeenCalled()
    expect(messaging.sendEmail).not.toHaveBeenCalled()
  })

  it('requires the inviter to have a publisher profile', async () => {
    publisherModel.findOne.mockResolvedValue(null)

    const act = () => service.send(INVITER, EMAIL, ORIGIN)

    await expect(act()).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    expect(accounts.findOrCreateAccountByEmail).not.toHaveBeenCalled()
  })

  it('rejects inviting yourself', async () => {
    accounts.findOrCreateAccountByEmail.mockResolvedValue(INVITER)

    const act = () => service.send(INVITER, EMAIL, ORIGIN)

    await expect(act()).rejects.toThrow('You cannot invite yourself')
    expect(messaging.sendEmail).not.toHaveBeenCalled()
  })

  it('rejects when the user already trusts the inviter', async () => {
    publishers.isTrustedPerson.mockResolvedValue(true)

    const act = () => service.send(INVITER, EMAIL, ORIGIN)

    await expect(act()).rejects.toMatchObject({ code: 'CONFLICT' })
    expect(inviteModel.create).not.toHaveBeenCalled()
  })
})

describe('get', () => {
  it('describes the invite for the invited account', async () => {
    givenInvite()

    const result = await service.get(TOKEN, INVITEE)

    expect(inviteModel.findOne).toHaveBeenCalledWith({ tokenHash: hash(TOKEN) })
    expect(result).toEqual({
      email: EMAIL,
      status: PublisherInviteStatus.PENDING,
      expired: false,
      isForCurrentUser: true,
      inviter: { title: 'Inviter <Studio>' },
    })
  })

  it('flags an invite opened by another account', async () => {
    givenInvite()

    const result = await service.get(TOKEN, 'someone-else')

    expect(result.isForCurrentUser).toBe(false)
  })

  it('rejects an unknown token', async () => {
    inviteModel.findOne.mockResolvedValue(null)

    const act = () => service.get(TOKEN, INVITEE)

    await expect(act()).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})

describe('accept', () => {
  it('adds the inviter to an existing publisher’s trusted persons', async () => {
    const invite = givenInvite()
    const invitee = { updateOne: vi.fn() }
    publisherModel.findOne.mockResolvedValue(invitee)

    await service.accept(TOKEN, INVITEE)

    expect(invitee.updateOne).toHaveBeenCalledWith({ $addToSet: { trustedPersonIds: INVITER } })
    expect(invite.status).toBe(PublisherInviteStatus.ACCEPTED)
    expect(invite.save).toHaveBeenCalled()
  })

  it('creates a publisher profile for a new user', async () => {
    givenInvite()
    publisherModel.findOne.mockResolvedValue(null)

    await service.accept(TOKEN, INVITEE)

    expect(publisherModel.create).toHaveBeenCalledWith({
      sub: INVITEE,
      title: 'invitee',
      evmAddress: '0xinvitee',
      trustedPersonIds: [INVITER],
    })
  })

  it('rejects an account other than the invited one', async () => {
    const invite = givenInvite()

    const act = () => service.accept(TOKEN, 'someone-else')

    await expect(act()).rejects.toThrow(`This invite was sent to ${EMAIL}`)
    expect(invite.save).not.toHaveBeenCalled()
  })

  it('rejects an expired invite', async () => {
    const invite = givenInvite({ expiresAt: new Date(Date.now() - HOUR) })

    const act = () => service.accept(TOKEN, INVITEE)

    await expect(act()).rejects.toThrow('This invite has expired')
    expect(invite.save).not.toHaveBeenCalled()
  })

  it('rejects an invite that was already answered', async () => {
    givenInvite({ status: PublisherInviteStatus.DECLINED })

    const act = () => service.accept(TOKEN, INVITEE)

    await expect(act()).rejects.toThrow('This invite was already declined')
    expect(publisherModel.create).not.toHaveBeenCalled()
  })
})

describe('decline', () => {
  it('marks the invite declined without granting access', async () => {
    const invite = givenInvite()

    await service.decline(TOKEN, INVITEE)

    expect(invite.status).toBe(PublisherInviteStatus.DECLINED)
    expect(invite.save).toHaveBeenCalled()
    expect(publisherModel.create).not.toHaveBeenCalled()
  })
})

describe('listSent', () => {
  it('lists pending invites with expiry and resend cooldown', async () => {
    const sort = vi.fn().mockResolvedValue([
      {
        id: 'a',
        email: 'a@example.com',
        expiresAt: new Date(Date.now() + HOUR),
        lastSentAt: new Date(Date.now() - 5 * MINUTE),
      },
      {
        id: 'b',
        email: 'b@example.com',
        expiresAt: new Date(Date.now() - HOUR),
        createdAt: new Date(Date.now() - 2 * HOUR),
      },
    ])
    inviteModel.find.mockReturnValue({ sort })

    const result = await service.listSent(INVITER)

    expect(inviteModel.find).toHaveBeenCalledWith({ inviterSub: INVITER, status: PublisherInviteStatus.PENDING })
    expect(result).toEqual([
      { id: 'a', email: 'a@example.com', expired: false, resendInMs: expect.any(Number) },
      { id: 'b', email: 'b@example.com', expired: true, resendInMs: 0 },
    ])
    expect(result[0]!.resendInMs).toBeGreaterThan(9 * MINUTE)
    expect(result[0]!.resendInMs).toBeLessThanOrEqual(10 * MINUTE)
  })
})

describe('resend', () => {
  it('issues a fresh token, extends the expiry and emails the new link', async () => {
    const invite = givenInvite({ tokenHash: hash(TOKEN), expiresAt: new Date(Date.now() - HOUR) })

    await service.resend(INVITER, INVITE_ID, ORIGIN)

    const token = /\/authed\/invites\/([\w-]+)/.exec(sentEmail().text)![1]!
    expect(inviteModel.findOne).toHaveBeenCalledWith({
      _id: INVITE_ID,
      inviterSub: INVITER,
      status: PublisherInviteStatus.PENDING,
    })
    expect(token).not.toBe(TOKEN)
    expect(invite).toMatchObject({ tokenHash: hash(token) })
    expect(invite.expiresAt.getTime()).toBeGreaterThan(Date.now() + 23 * HOUR)
    expect(invite.lastSentAt.getTime()).toBeGreaterThan(Date.now() - MINUTE)
    expect(invite.save).toHaveBeenCalled()
    expect(sentEmail()).toMatchObject({ to: EMAIL })
  })

  it('rejects a resend within 15 minutes of the last one', async () => {
    const invite = givenInvite({ lastSentAt: new Date(Date.now() - 14 * MINUTE) })

    const act = () => service.resend(INVITER, INVITE_ID, ORIGIN)

    await expect(act()).rejects.toThrow('You can resend it in 1 min')
    expect(invite.save).not.toHaveBeenCalled()
    expect(messaging.sendEmail).not.toHaveBeenCalled()
  })

  it('falls back to the creation time for invites sent before resend existed', async () => {
    givenInvite({ lastSentAt: undefined, createdAt: new Date(Date.now() - 5 * MINUTE) })

    const act = () => service.resend(INVITER, INVITE_ID, ORIGIN)

    await expect(act()).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' })
  })

  it('rejects an invite that is not a pending invite of the caller', async () => {
    const act = () => service.resend(INVITER, INVITE_ID, ORIGIN)

    await expect(act()).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(messaging.sendEmail).not.toHaveBeenCalled()
  })

  it('rejects a malformed invite id without querying', async () => {
    const act = () => service.resend(INVITER, 'not-an-id', ORIGIN)

    await expect(act()).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(inviteModel.findOne).not.toHaveBeenCalled()
  })
})
