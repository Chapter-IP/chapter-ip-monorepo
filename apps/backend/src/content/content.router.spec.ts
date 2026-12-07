import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConfigService } from '@nestjs/config'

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

const contentModel = {
  findById: vi.fn(),
  updateById: vi.fn(),
  create: vi.fn(),
}
const commonContent = {
  verifyIsOwnerById: vi.fn(),
  verifySubIsTokenOwner: vi.fn(),
  getContentNftContractAddress: vi.fn(),
}
const publishers = {
  findById: vi.fn(),
  isTrustedPerson: vi.fn(),
}
const notifications = { getModel: () => ({ create: vi.fn() }) }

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

const givenContent = (content: { status: ContentStatus; tokenId?: string; createdBySub?: string }) => {
  contentModel.findById.mockResolvedValue({ id: 'content-id', sub: OWNER, ...content })
}

const givenTokenHeldByOwner = (held: boolean) => {
  commonContent.verifySubIsTokenOwner.mockResolvedValue(held ? [true, null] : [false, 'not owner'])
}

beforeEach(() => {
  vi.clearAllMocks()
  commonContent.verifyIsOwnerById.mockResolvedValue([true, null])
  commonContent.getContentNftContractAddress.mockResolvedValue('0xcontract')
  publishers.isTrustedPerson.mockImplementation((owner: string, actor: string) =>
    Promise.resolve(owner === OWNER && actor === TRUSTED),
  )
  contentModel.updateById.mockImplementation((_id: string, update: object) => Promise.resolve(update))
  contentModel.create.mockImplementation((doc: object) => Promise.resolve({ id: 'new-id', ...doc }))
})

describe('updateContentMetadata', () => {
  it('rejects actors that cannot edit the content', async () => {
    commonContent.verifyIsOwnerById.mockResolvedValue([false, 'Forbidden'])

    const act = () => router.updateContentMetadata(ctxFor(STRANGER), { contentId: 'content-id' })

    await expect(act()).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it('lets the owner activate without checking the token holder', async () => {
    givenContent({ status: ContentStatus.DRAFT, tokenId: '1' })

    await router.updateContentMetadata(ctxFor(OWNER), { contentId: 'content-id', status: ContentStatus.ACTIVE })

    expect(commonContent.verifySubIsTokenOwner).not.toHaveBeenCalled()
    expect(contentModel.updateById).toHaveBeenCalledWith('content-id', expect.objectContaining({ status: 'ACTIVE' }))
  })

  it('lets a trusted person activate once the owner holds the token', async () => {
    givenContent({ status: ContentStatus.DRAFT, tokenId: '1', createdBySub: TRUSTED })
    givenTokenHeldByOwner(true)

    await router.updateContentMetadata(ctxFor(TRUSTED), { contentId: 'content-id', status: ContentStatus.ACTIVE })

    expect(commonContent.verifySubIsTokenOwner).toHaveBeenCalledWith(OWNER, '1')
    expect(contentModel.updateById).toHaveBeenCalledWith('content-id', expect.objectContaining({ status: 'ACTIVE' }))
  })

  it('lets a trusted person store the token id on a draft before the transfer', async () => {
    givenContent({ status: ContentStatus.DRAFT, createdBySub: TRUSTED })

    await router.updateContentMetadata(ctxFor(TRUSTED), { contentId: 'content-id', tokenId: '1' })

    expect(commonContent.verifySubIsTokenOwner).not.toHaveBeenCalled()
    expect(contentModel.updateById).toHaveBeenCalledWith('content-id', { tokenId: '1' })
  })

  it('blocks a trusted person from activating before the transfer', async () => {
    givenContent({ status: ContentStatus.DRAFT, tokenId: '1', createdBySub: TRUSTED })
    givenTokenHeldByOwner(false)

    const act = () =>
      router.updateContentMetadata(ctxFor(TRUSTED), { contentId: 'content-id', status: ContentStatus.ACTIVE })

    await expect(act()).rejects.toThrow('Token has not been transferred to the content owner yet')
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it('blocks a trusted person from activating content that has no token', async () => {
    givenContent({ status: ContentStatus.DRAFT, createdBySub: TRUSTED })

    const act = () =>
      router.updateContentMetadata(ctxFor(TRUSTED), { contentId: 'content-id', status: ContentStatus.ACTIVE })

    await expect(act()).rejects.toThrow('Content must be minted before it can be activated')
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it('blocks a trusted person from attaching an untransferred token to active content', async () => {
    givenContent({ status: ContentStatus.ACTIVE, createdBySub: TRUSTED })
    givenTokenHeldByOwner(false)

    const act = () => router.updateContentMetadata(ctxFor(TRUSTED), { contentId: 'content-id', tokenId: '1' })

    await expect(act()).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it("blocks a trusted person from activating the owner's own draft while holding the token", async () => {
    givenContent({ status: ContentStatus.DRAFT, tokenId: '1' })
    givenTokenHeldByOwner(false)

    const act = () =>
      router.updateContentMetadata(ctxFor(TRUSTED), { contentId: 'content-id', status: ContentStatus.ACTIVE })

    await expect(act()).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(contentModel.updateById).not.toHaveBeenCalled()
  })

  it('blocks a former trusted person who created the content and still holds the token', async () => {
    givenContent({ status: ContentStatus.ACTIVE, tokenId: '1', createdBySub: STRANGER })
    givenTokenHeldByOwner(false)

    const act = () => router.updateContentMetadata(ctxFor(STRANGER), { contentId: 'content-id', tags: ['x'] })

    await expect(act()).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('keeps letting an unrelated on-chain token holder edit active content', async () => {
    givenContent({ status: ContentStatus.ACTIVE, tokenId: '1' })

    await router.updateContentMetadata(ctxFor(STRANGER), { contentId: 'content-id', tags: ['x'] })

    expect(commonContent.verifySubIsTokenOwner).not.toHaveBeenCalled()
    expect(contentModel.updateById).toHaveBeenCalled()
  })
})

describe('registerContent', () => {
  const metadata = { name: 'Work' } as never

  it('registers a draft for the current user when no owner is given', async () => {
    const result = await router.registerContent(ctxFor(OWNER), { metadata })

    expect(result).toMatchObject({ sub: OWNER, status: ContentStatus.DRAFT })
    expect(result).not.toHaveProperty('createdBySub')
  })

  it('registers a draft for an owner who trusts the current user', async () => {
    publishers.findById.mockResolvedValue({ sub: OWNER })

    const result = await router.registerContent(ctxFor(TRUSTED), { metadata, ownerId: 'owner-id' })

    expect(result).toMatchObject({ sub: OWNER, createdBySub: TRUSTED, status: ContentStatus.DRAFT })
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
