import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ForbiddenException } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'

import { NOTIFICATION_TYPE } from '@repo/notifications'

import type { TAppContextWithTokenPayload } from '../common/auth/auth.types.js'
import type { CommonEvmService } from '../common/evm/evm.service.js'
import type { CommonNotificationService } from '../common/notification/notification.service.js'
import type { PublisherService } from '../publisher/publisher.service.js'
import type { ContentModelService } from './content-model.service.js'
import type { ContentService } from './content.service.js'
import type { FileService } from './file/file.service.js'
import type { PurchaseHistoryService } from './purchase-history/purchase-history.service.js'
import { ContentRouter } from './content.router.js'
import { ContentStatus } from './content.schema.js'

const OWNER = 'owner-sub'
const TRUSTED = 'trusted-sub'
const STRANGER = 'stranger-sub'

const contentModel = { create: vi.fn() }
const commonContent = {
  updateContent: vi.fn(),
  verifySubIsTokenOwner: vi.fn(),
  getContentNftContractAddress: vi.fn(),
}
const publishers = {
  findById: vi.fn(),
  isTrustedPerson: vi.fn(),
}
const notificationCreate = vi.fn()
const notifications = { getModel: () => ({ create: notificationCreate }) }

const router = new ContentRouter(
  {} as ConfigService,
  contentModel as unknown as ContentModelService,
  {} as FileService,
  {} as CommonEvmService,
  commonContent as unknown as ContentService,
  notifications as unknown as CommonNotificationService,
  {} as PurchaseHistoryService,
  publishers as unknown as PublisherService,
)

const ctxFor = (sub: string) => ({ authTokenPayload: { sub } }) as TAppContextWithTokenPayload

beforeEach(() => {
  vi.clearAllMocks()
  commonContent.getContentNftContractAddress.mockResolvedValue('0xcontract')
  publishers.isTrustedPerson.mockImplementation((owner: string, actor: string) =>
    Promise.resolve(owner === OWNER && actor === TRUSTED),
  )
  contentModel.create.mockImplementation((doc: object) => Promise.resolve({ id: 'new-id', ...doc }))
})

describe('updateContentMetadata', () => {
  it('delegates to the content service as the signed-in user', async () => {
    commonContent.updateContent.mockResolvedValue({ id: 'content-id' })

    const result = await router.updateContentMetadata(ctxFor(TRUSTED), { contentId: 'content-id', tags: ['x'] })

    expect(result).toEqual({ id: 'content-id' })
    expect(commonContent.updateContent).toHaveBeenCalledWith(TRUSTED, { contentId: 'content-id', tags: ['x'] })
  })

  it('maps a forbidden update to a tRPC FORBIDDEN error', async () => {
    commonContent.updateContent.mockRejectedValue(new ForbiddenException('Token has not been transferred'))

    const act = () => router.updateContentMetadata(ctxFor(TRUSTED), { contentId: 'content-id' })

    await expect(act()).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Token has not been transferred' })
  })
})

describe('registerContent', () => {
  const metadata = { name: 'Work' } as never

  it('registers a draft for the current user when no owner is given', async () => {
    const result = await router.registerContent(ctxFor(OWNER), { metadata })

    expect(result).toMatchObject({ sub: OWNER, status: ContentStatus.DRAFT })
    expect(result).not.toHaveProperty('createdBySub')
  })

  it('notifies only the current user once when they upload for themselves', async () => {
    await router.registerContent(ctxFor(OWNER), { metadata })

    expect(notificationCreate).toHaveBeenCalledTimes(1)
    expect(notificationCreate).toHaveBeenCalledWith([
      expect.objectContaining({ sub: OWNER, type: NOTIFICATION_TYPE.CONTENT_CREATED }),
    ])
  })

  it('registers a draft for an owner who trusts the current user', async () => {
    publishers.findById.mockResolvedValue({ sub: OWNER })

    const result = await router.registerContent(ctxFor(TRUSTED), { metadata, ownerId: 'owner-id' })

    expect(result).toMatchObject({ sub: OWNER, createdBySub: TRUSTED, status: ContentStatus.DRAFT })
  })

  it('notifies both the owner and the acting publisher on a delegated upload', async () => {
    publishers.findById.mockResolvedValue({ sub: OWNER })

    await router.registerContent(ctxFor(TRUSTED), { metadata, ownerId: 'owner-id' })

    expect(notificationCreate).toHaveBeenCalledTimes(1)
    const [recipients] = notificationCreate.mock.calls[0]
    expect(recipients).toHaveLength(2)
    expect(recipients).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sub: OWNER, type: NOTIFICATION_TYPE.CONTENT_CREATED }),
        expect.objectContaining({ sub: TRUSTED, type: NOTIFICATION_TYPE.CONTENT_CREATED }),
      ]),
    )
  })

  it('rejects an owner who does not trust the current user', async () => {
    publishers.findById.mockResolvedValue({ sub: OWNER })

    const act = () => router.registerContent(ctxFor(STRANGER), { metadata, ownerId: 'owner-id' })

    await expect(act()).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(contentModel.create).not.toHaveBeenCalled()
  })

  it('rejects an unknown owner', async () => {
    publishers.findById.mockResolvedValue(null)

    const act = () => router.registerContent(ctxFor(TRUSTED), { metadata, ownerId: 'missing' })

    await expect(act()).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(contentModel.create).not.toHaveBeenCalled()
  })
})
