import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ForbiddenException } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'

import { NOTIFICATION_TYPE } from '@repo/notifications'

import type { CommonEvmService } from '../common/evm/evm.service.js'
import type { CommonLicenseService } from '../common/license/license.service.js'
import type { CommonNotificationService } from '../common/notification/notification.service.js'
import type { EvmEventService } from '../evm-listener/evm-event.service.js'
import type { PublisherService } from '../publisher/publisher.service.js'
import type { ContentModelService } from './content-model.service.js'
import type { FileService } from './file/file.service.js'
import { ContentService } from './content.service.js'
import { ContentStatus } from './content.schema.js'

const OWNER = 'owner-sub'
const TRUSTED = 'trusted-sub'
const STRANGER = 'stranger-sub'

const contentCreate = vi.fn()
const fileCreate = vi.fn()
const notificationCreate = vi.fn()
const transaction = vi.fn()

const contentModel = {
  findById: vi.fn(),
  updateById: vi.fn(),
  create: contentCreate,
  getModel: () => ({ create: contentCreate, db: { transaction } }),
}

const fileService = {
  createUploadUrl: vi.fn(),
  getBucketName: (bucket: string) => bucket,
  getModel: () => ({ create: fileCreate }),
}

const notificationService = { getModel: () => ({ create: notificationCreate }) }

const publishers = { findById: vi.fn(), isTrustedPerson: vi.fn() }
const config = {
  get: (key: string) =>
    ({
      'evm.contentNftContractAddress': '0x0000000000000000000000000000000000000001',
      'evm.licenseNftContractAddress': '0x0000000000000000000000000000000000000002',
    })[key],
}

const service = new ContentService(
  config as unknown as ConfigService,
  { getProvider: () => null } as unknown as CommonEvmService,
  {} as CommonLicenseService,
  contentModel as unknown as ContentModelService,
  fileService as unknown as FileService,
  {} as EvmEventService,
  publishers as unknown as PublisherService,
  notificationService as unknown as CommonNotificationService,
)
const verifyIsOwnerById = vi.spyOn(service, 'verifyIsOwnerById')
const verifySubIsTokenOwner = vi.spyOn(service, 'verifySubIsTokenOwner')
const createContentFileUploadUrl = vi.spyOn(service, 'createContentFileUploadUrl')
const mintRegisteredContent = vi.spyOn(
  service as unknown as { mintRegisteredContent: () => Promise<void> },
  'mintRegisteredContent',
)

const givenContent = (content: { status: ContentStatus; tokenId?: string; createdBySub?: string }) => {
  contentModel.findById.mockResolvedValue({ id: 'content-id', sub: OWNER, ...content })
}

const givenTokenHeldByOwner = (held: boolean) => {
  verifySubIsTokenOwner.mockResolvedValue(held ? [true, null] : [false, 'not owner'])
}

beforeEach(() => {
  vi.clearAllMocks()
  verifyIsOwnerById.mockResolvedValue([true, null])
  verifySubIsTokenOwner.mockReset()
  publishers.isTrustedPerson.mockImplementation((owner: string, actor: string) =>
    Promise.resolve(owner === OWNER && actor === TRUSTED),
  )
  contentModel.updateById.mockImplementation((_id: string, update: object) => Promise.resolve(update))
  createContentFileUploadUrl.mockResolvedValue({ url: 'upload-url', key: 'upload-key' })
  mintRegisteredContent.mockResolvedValue(undefined)
  transaction.mockImplementation((callback: (session: object) => unknown) => callback({}))
  contentCreate.mockImplementation((docs: object[]) =>
    docs.map((doc) => ({ id: 'new-id', ...doc, toJSON: () => ({ id: 'new-id', ...doc }) })),
  )
  fileCreate.mockImplementation((docs: object[]) => docs.map((doc) => ({ ...doc, toJSON: () => doc })))
})

describe('updateContent', () => {
  it('rejects actors that cannot edit the content', async () => {
    verifyIsOwnerById.mockResolvedValue([false, 'Forbidden'])

    const act = () => service.updateContent(STRANGER, { contentId: 'content-id' })

    await expect(act()).rejects.toBeInstanceOf(ForbiddenException)
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it('lets the owner activate without checking the token holder', async () => {
    givenContent({ status: ContentStatus.DRAFT, tokenId: '1' })

    await service.updateContent(OWNER, { contentId: 'content-id', status: ContentStatus.ACTIVE })

    expect(verifySubIsTokenOwner).not.toHaveBeenCalled()
    expect(contentModel.updateById).toHaveBeenCalledWith('content-id', expect.objectContaining({ status: 'ACTIVE' }))
  })

  it('lets a trusted person activate once the owner holds the token', async () => {
    givenContent({ status: ContentStatus.DRAFT, tokenId: '1', createdBySub: TRUSTED })
    givenTokenHeldByOwner(true)

    await service.updateContent(TRUSTED, { contentId: 'content-id', status: ContentStatus.ACTIVE })

    expect(verifySubIsTokenOwner).toHaveBeenCalledWith(OWNER, '1')
    expect(contentModel.updateById).toHaveBeenCalledWith('content-id', expect.objectContaining({ status: 'ACTIVE' }))
  })

  it('lets a trusted person store the token id on a draft before the transfer', async () => {
    givenContent({ status: ContentStatus.DRAFT, createdBySub: TRUSTED })

    await service.updateContent(TRUSTED, { contentId: 'content-id', tokenId: '1' })

    expect(verifySubIsTokenOwner).not.toHaveBeenCalled()
    expect(contentModel.updateById).toHaveBeenCalledWith('content-id', { tokenId: '1' })
  })

  it('blocks a trusted person from activating before the transfer', async () => {
    givenContent({ status: ContentStatus.DRAFT, tokenId: '1', createdBySub: TRUSTED })
    givenTokenHeldByOwner(false)

    const act = () => service.updateContent(TRUSTED, { contentId: 'content-id', status: ContentStatus.ACTIVE })

    await expect(act()).rejects.toThrow('Token has not been transferred to the content owner yet')
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it('blocks a trusted person from activating content that has no token', async () => {
    givenContent({ status: ContentStatus.DRAFT, createdBySub: TRUSTED })

    const act = () => service.updateContent(TRUSTED, { contentId: 'content-id', status: ContentStatus.ACTIVE })

    await expect(act()).rejects.toThrow('Content must be minted before it can be activated')
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it('blocks a trusted person from attaching an untransferred token to active content', async () => {
    givenContent({ status: ContentStatus.ACTIVE, createdBySub: TRUSTED })
    givenTokenHeldByOwner(false)

    const act = () => service.updateContent(TRUSTED, { contentId: 'content-id', tokenId: '1' })

    await expect(act()).rejects.toBeInstanceOf(ForbiddenException)
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it("blocks a trusted person from activating the owner's own draft while holding the token", async () => {
    givenContent({ status: ContentStatus.DRAFT, tokenId: '1' })
    givenTokenHeldByOwner(false)

    const act = () => service.updateContent(TRUSTED, { contentId: 'content-id', status: ContentStatus.ACTIVE })

    await expect(act()).rejects.toBeInstanceOf(ForbiddenException)
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it('blocks a former trusted person who created the content and still holds the token', async () => {
    givenContent({ status: ContentStatus.ACTIVE, tokenId: '1', createdBySub: STRANGER })
    givenTokenHeldByOwner(false)

    const act = () => service.updateContent(STRANGER, { contentId: 'content-id', tags: ['x'] })

    await expect(act()).rejects.toBeInstanceOf(ForbiddenException)
  })

  it('keeps letting an unrelated on-chain token holder edit active content', async () => {
    givenContent({ status: ContentStatus.ACTIVE, tokenId: '1' })

    await service.updateContent(STRANGER, { contentId: 'content-id', tags: ['x'] })

    expect(verifySubIsTokenOwner).not.toHaveBeenCalled()
    expect(contentModel.updateById).toHaveBeenCalled()
  })
})

describe('createPublisherContent', () => {
  const files = [{ label: '', filename: 'work.pdf', mimetype: 'application/pdf', bucket: 'content' as const }]
  const metadata = { name: 'Work' }

  const givenPublisher = (id: string, sub: string) => ({ _id: { equals: (other: string) => other === id }, sub })

  const givenPublishers = (actorId: string, actorSub: string, ownerId: string, ownerSub: string) => {
    const actor = givenPublisher(actorId, actorSub)
    const owner = givenPublisher(ownerId, ownerSub)
    publishers.findById.mockImplementation((id: string) => Promise.resolve(id === ownerId ? owner : actor))
  }

  const givenRecipients = () => {
    expect(notificationCreate).toHaveBeenCalledTimes(1)
    const [recipients] = notificationCreate.mock.calls[0]
    return recipients as Array<{ sub: string; type: string }>
  }

  it('notifies the owner and the acting publisher on a delegated upload', async () => {
    givenPublishers('actor-id', TRUSTED, 'owner-id', OWNER)

    await service.createPublisherContent('actor-id', { metadata, files, ownerId: 'owner-id' })

    expect(contentCreate).toHaveBeenCalledWith(
      [expect.objectContaining({ sub: OWNER, createdBySub: TRUSTED })],
      expect.anything(),
    )
    const recipients = givenRecipients()
    expect(recipients).toHaveLength(2)
    expect(recipients).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sub: OWNER, type: NOTIFICATION_TYPE.CONTENT_CREATED }),
        expect.objectContaining({ sub: TRUSTED, type: NOTIFICATION_TYPE.CONTENT_CREATED }),
      ]),
    )
  })

  it('notifies a publisher uploading for themselves only once', async () => {
    publishers.findById.mockResolvedValue(givenPublisher('actor-id', OWNER))

    await service.createPublisherContent('actor-id', { metadata, files })

    const created = contentCreate.mock.calls[0]?.[0]?.[0] as Record<string, unknown>
    expect(created).toMatchObject({ sub: OWNER })
    expect(created.createdBySub).toBeUndefined()
    const recipients = givenRecipients()
    expect(recipients).toHaveLength(1)
    expect(recipients[0]).toMatchObject({ sub: OWNER, type: NOTIFICATION_TYPE.CONTENT_CREATED })
  })
})
