import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ForbiddenException } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'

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

const contentModel = { findById: vi.fn(), updateById: vi.fn() }
const publishers = { isTrustedPerson: vi.fn() }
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
  {} as FileService,
  {} as EvmEventService,
  publishers as unknown as PublisherService,
  {} as CommonNotificationService,
)
const verifyIsOwnerById = vi.spyOn(service, 'verifyIsOwnerById')
const verifySubIsTokenOwner = vi.spyOn(service, 'verifySubIsTokenOwner')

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
