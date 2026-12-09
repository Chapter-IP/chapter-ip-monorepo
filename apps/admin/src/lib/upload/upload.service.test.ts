import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  createImagePreview: vi.fn(),
  uploadFileToBucket: vi.fn(),
}))

vi.mock('$lib', () => ({
  authStore: {
    state: {
      accessToken: 'access-token',
    },
  },
}))

vi.mock('@repo/fe-services', () => ({
  r2BaseConfig: {
    defaultImageUrl: 'https://example.com/default.png',
  },
}))

vi.mock('./image-preview.service', () => ({
  createImagePreview: mocks.createImagePreview,
  isPreviewImage: (file: File) => {
    if (file.type.startsWith('image/')) return true
    const fileName = file.name ?? ''
    const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase()
    return ['.avif', '.gif', '.jpeg', '.jpg', '.png', '.svg', '.webp'].includes(extension)
  },
}))

vi.mock('./file-upload.service', () => ({
  default: mocks.uploadFileToBucket,
}))

import UploadService from './upload.service'
import { syncWorkSample } from '../../routes/authed/creativeWorks/service/work-previews'
vi.mock('@repo/ui-components', () => ({ notify: vi.fn(), ToastType: { FAIL: 'fail' } }))
import { STATUS } from '../../routes/authed/likeness/constants/constants'

const createTrpcClient = () => {
  const createContentFileUploadUrl = vi
    .fn()
    .mockResolvedValueOnce({ url: 'original-url', key: 'original-key' })
    .mockResolvedValueOnce({ url: 'preview-url', key: 'preview-key' })
  const registerContentFile = vi.fn().mockResolvedValue({})

  const client = {
    contents: {
      registerContent: {
        mutate: vi.fn().mockResolvedValue({ id: 'content-id' }),
      },
      updateContentMetadata: {
        mutate: vi.fn().mockResolvedValue({}),
      },
      createContentFileUploadUrl: {
        mutate: createContentFileUploadUrl,
      },
      registerContentFile: {
        mutate: registerContentFile,
      },
      removeContentFile: {
        mutate: vi.fn().mockResolvedValue({ ok: true }),
      },
      getContentById: {
        query: vi.fn().mockResolvedValue({
          id: 'content-id',
          metadata: {
            profile: {
              fullLegalName: 'Jane Actor',
              stageName: 'J. A.',
              bio: 'Bio',
            },
            licensing: {
              licensePrices: {
                perpetual: 10,
                'single-use': 5,
              },
            },
          },
          files: [
            { id: 'file-1', key: 'content-key', bucket: 'content' },
            { id: 'file-2', key: 'preview-key', bucket: 'preview' },
          ],
        }),
      },
      uploadTokenMetadata: {
        mutate: vi.fn().mockResolvedValue({}),
      },
    },
  }

  return { client, createContentFileUploadUrl, registerContentFile }
}

const createService = (blockchainService: Record<string, unknown> = {}) => new UploadService(blockchainService as never)

describe('UploadService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('forwards upload progress callbacks during content file uploads', async () => {
    const original = new File(['original'], 'image.jpg', { type: 'image/jpg' })
    const preview = new File(['preview'], 'image.jpg', { type: 'image/jpeg' })
    const { client } = createTrpcClient()
    mocks.createImagePreview.mockResolvedValue(preview)
    const onUploadProgress = vi.fn()
    mocks.uploadFileToBucket.mockImplementation(async (_file, _url, progress) => {
      progress?.(0.5)
      progress?.(1)
    })
    const service = createService()

    await service.uploadContentFiles({
      contentId: 'content-id',
      uploads: [{ file: original, name: 'headshot_1' }],
      trpcClient: client as never,
      onUploadProgress,
    })

    expect(onUploadProgress).toHaveBeenCalled()
    expect(onUploadProgress.mock.calls.some((call) => call[0].phase === 'uploading')).toBe(true)
    expect(onUploadProgress.mock.calls.at(-1)?.[0]).toMatchObject({
      phase: 'uploading',
      overallProgress: 1,
    })
  })

  it('uploads an image preview to the preview bucket without registering it', async () => {
    const original = new File(['original'], 'image.jpg', { type: 'image/jpg' })
    const preview = new File(['preview'], 'image.jpg', { type: 'image/jpeg' })
    const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
    mocks.createImagePreview.mockResolvedValue(preview)
    const service = createService()

    const result = await service.uploadContentFiles({
      contentId: 'content-id',
      uploads: [{ file: original, name: 'headshot_1' }],
      trpcClient: client as never,
    })

    expect(result).toEqual({ keys: ['original-key'] })
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(1, {
      contentId: 'content-id',
      mimetype: 'image/jpg',
      bucket: 'content',
      filename: 'headshot_1',
      extension: 'jpg',
    })
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(2, {
      contentId: 'content-id',
      mimetype: 'image/jpeg',
      filename: 'headshot_1',
      extension: 'jpg',
      bucket: 'preview',
    })
    expect(mocks.uploadFileToBucket).toHaveBeenNthCalledWith(2, preview, 'preview-url', expect.any(Function))
    expect(registerContentFile).toHaveBeenCalledWith({
      contentId: 'content-id',
      key: 'original-key',
      bucket: 'content',
      filename: 'headshot_1.jpg',
      mimetype: 'image/jpg',
      label: 'headshot_1.jpg',
    })
  })

  it('keeps the gif extension for gif previews', async () => {
    const original = new File(['original'], 'portrait.gif', { type: 'image/gif' })
    const preview = new File(['preview'], 'portrait.gif', { type: 'image/gif' })
    const { client, createContentFileUploadUrl } = createTrpcClient()
    mocks.createImagePreview.mockResolvedValue(preview)
    const service = createService()

    await service.uploadContentFiles({
      contentId: 'content-id',
      uploads: [{ file: original, name: 'headshot_1' }],
      trpcClient: client as never,
    })

    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(1, {
      contentId: 'content-id',
      mimetype: 'image/gif',
      bucket: 'content',
      filename: 'headshot_1',
      extension: 'gif',
    })
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(2, {
      contentId: 'content-id',
      mimetype: 'image/gif',
      filename: 'headshot_1',
      extension: 'gif',
      bucket: 'preview',
    })
  })

  it('keeps the original upload successful when preview creation fails', async () => {
    const original = new File(['original'], 'image.png', { type: 'image/png' })
    const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
    const previewError = new Error('preview failed')
    mocks.createImagePreview.mockRejectedValue(previewError)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const service = createService()

    const result = await service.uploadContentFiles({
      contentId: 'content-id',
      uploads: [{ file: original, name: 'bodyshot_1' }],
      trpcClient: client as never,
    })

    expect(result).toEqual({ keys: ['original-key'] })
    expect(createContentFileUploadUrl).toHaveBeenCalledTimes(1)
    expect(mocks.uploadFileToBucket).toHaveBeenCalledTimes(1)
    expect(registerContentFile).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledWith('Failed to upload preview for image.png', previewError)
  })

  it('still reaches overall progress of 1 when preview creation fails', async () => {
    const original = new File(['original'], 'image.png', { type: 'image/png' })
    const { client } = createTrpcClient()
    mocks.createImagePreview.mockRejectedValue(new Error('preview failed'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const onUploadProgress = vi.fn()
    const service = createService()

    await service.uploadContentFiles({
      contentId: 'content-id',
      uploads: [{ file: original, name: 'bodyshot_1' }],
      trpcClient: client as never,
      onUploadProgress,
    })

    expect(onUploadProgress.mock.calls.at(-1)?.[0]).toMatchObject({
      phase: 'uploading',
      overallProgress: 1,
    })
  })

  it('mirrors the original file to the public preview bucket when publishOriginal is true', async () => {
    const original = new File(['lyrics'], 'work_1.txt', { type: 'text/plain' })
    const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
    const service = createService()

    const result = await service.uploadContentFiles({
      contentId: 'content-id',
      uploads: [{ file: original, name: 'work_1' }],
      trpcClient: client as never,
      includePreviews: false,
      publishOriginal: true,
    })

    expect(result).toEqual({ keys: ['original-key'] })
    expect(createContentFileUploadUrl).toHaveBeenCalledTimes(2)
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(1, {
      contentId: 'content-id',
      mimetype: 'text/plain',
      bucket: 'content',
      filename: 'work_1',
      extension: 'txt',
    })
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(2, {
      contentId: 'content-id',
      mimetype: 'text/plain',
      bucket: 'preview',
      filename: 'work_1',
      extension: 'txt',
    })
    expect(mocks.uploadFileToBucket).toHaveBeenCalledTimes(2)
    expect(mocks.uploadFileToBucket).toHaveBeenNthCalledWith(1, original, 'original-url', expect.any(Function))
    expect(mocks.uploadFileToBucket).toHaveBeenNthCalledWith(2, original, 'preview-url', expect.any(Function))
    expect(registerContentFile).toHaveBeenCalledTimes(2)
    expect(registerContentFile).toHaveBeenNthCalledWith(1, {
      contentId: 'content-id',
      key: 'original-key',
      bucket: 'content',
      filename: 'work_1.txt',
      mimetype: 'text/plain',
      label: 'work_1.txt',
    })
    expect(registerContentFile).toHaveBeenNthCalledWith(2, {
      contentId: 'content-id',
      key: 'preview-key',
      bucket: 'preview',
      filename: 'work_1.txt',
      mimetype: 'text/plain',
      label: 'work_1.txt',
    })
  })

  it('mirrors replaced files to the public preview bucket when publishOriginal is true', async () => {
    const newFile = new File(['lyrics v2'], 'songs/track.txt', { type: 'text/plain' })
    const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
    const service = createService()

    const result = await service.updateContentFiles({
      contentId: 'content-id',
      currentFiles: [
        { id: 'kept-file-id', key: 'kept-key' },
        { id: 'removed-file-id', key: 'removed-key' },
      ],
      keptFileIds: new Set(['kept-file-id']),
      uploads: [{ file: newFile, name: 'work_2' }],
      trpcClient: client as never,
      includePreviews: false,
      publishOriginal: true,
    })

    expect(result).toEqual({ keys: ['kept-key', 'original-key'] })
    expect(client.contents.removeContentFile.mutate).toHaveBeenCalledWith({ fileId: 'removed-file-id' })
    expect(createContentFileUploadUrl).toHaveBeenCalledTimes(2)
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(1, {
      contentId: 'content-id',
      mimetype: 'text/plain',
      bucket: 'content',
      filename: 'work_2',
      extension: 'txt',
    })
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(2, {
      contentId: 'content-id',
      mimetype: 'text/plain',
      bucket: 'preview',
      filename: 'work_2',
      extension: 'txt',
    })
    expect(registerContentFile).toHaveBeenCalledTimes(2)
    expect(registerContentFile).toHaveBeenNthCalledWith(2, {
      contentId: 'content-id',
      key: 'preview-key',
      bucket: 'preview',
      filename: 'work_2.txt',
      mimetype: 'text/plain',
      label: 'work_2.txt',
    })
  })

  it('saves a draft without minting a token', async () => {
    const original = new File(['original'], 'voice.mp3', { type: 'audio/mpeg' })
    const { client } = createTrpcClient()
    const blockchainService = {
      mintWithPrices: vi.fn(),
    }
    const service = createService(blockchainService)

    const result = await service.saveDraftContent({
      uploads: [{ file: original, name: 'voice_1' }],
      metadata: { type: 'likeness' },
      trpcClient: client as never,
    })

    expect(result).toEqual({ contentId: 'content-id', keys: ['original-key'] })
    expect(blockchainService.mintWithPrices).not.toHaveBeenCalled()
    expect(mocks.createImagePreview).not.toHaveBeenCalled()
    expect(client.contents.registerContent.mutate).toHaveBeenCalledWith({
      metadata: { type: 'likeness' },
    })
  })

  it('forwards withWatermark to createImagePreview', async () => {
    const original = new File(['original'], 'image.jpg', { type: 'image/jpeg' })
    const preview = new File(['preview'], 'image.jpg', { type: 'image/jpeg' })
    const { client } = createTrpcClient()
    mocks.createImagePreview.mockResolvedValue(preview)
    const service = createService()

    await service.saveDraftContent({
      uploads: [{ file: original, name: 'location' }],
      metadata: { type: 'location' },
      trpcClient: client as never,
      withWatermark: false,
    })

    expect(mocks.createImagePreview).toHaveBeenCalledWith(original, { withWatermark: false })
  })

  it('forwards tags to registerContent when saving a draft', async () => {
    const original = new File(['original'], 'location.jpg', { type: 'image/jpeg' })
    const { client } = createTrpcClient()
    const service = createService()

    await service.saveDraftContent({
      uploads: [{ file: original, name: 'location' }],
      metadata: { type: 'location', name: 'Citi Field' },
      tags: ['Baseball', 'Queens'],
      trpcClient: client as never,
    })

    expect(client.contents.registerContent.mutate).toHaveBeenCalledWith({
      metadata: { type: 'location', name: 'Citi Field' },
      tags: ['Baseball', 'Queens'],
    })
  })

  it('updates existing content files by removing deleted files and uploading new files', async () => {
    const newFile = new File(['original'], 'headshot.png', { type: 'image/png' })
    const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
    mocks.createImagePreview.mockResolvedValue(new File(['preview'], 'headshot.png', { type: 'image/jpeg' }))
    const service = createService()

    const result = await service.updateContentFiles({
      contentId: 'content-id',
      currentFiles: [
        { id: 'kept-file-id', key: 'kept-key' },
        { id: 'removed-file-id', key: 'removed-key' },
      ],
      keptFileIds: new Set(['kept-file-id']),
      uploads: [{ file: newFile, name: 'headshot_2' }],
      trpcClient: client as never,
    })

    expect(result).toEqual({ keys: ['kept-key', 'original-key'] })
    expect(client.contents.removeContentFile.mutate).toHaveBeenCalledWith({ fileId: 'removed-file-id' })
    expect(createContentFileUploadUrl).toHaveBeenCalledTimes(1)
    expect(registerContentFile).toHaveBeenCalledWith({
      contentId: 'content-id',
      key: 'original-key',
      bucket: 'content',
      filename: 'headshot_2.png',
      mimetype: 'image/png',
      label: 'headshot_2.png',
    })
    expect(mocks.createImagePreview).not.toHaveBeenCalled()
  })

  it('uploads preview files when updateContentFiles is called with includePreviews: true', async () => {
    const newFile = new File(['original'], 'headshot.png', { type: 'image/png' })
    const preview = new File(['preview'], 'headshot.png', { type: 'image/jpeg' })
    const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
    mocks.createImagePreview.mockResolvedValue(preview)
    const service = createService()

    const result = await service.updateContentFiles({
      contentId: 'content-id',
      currentFiles: [{ id: 'kept-file-id', key: 'kept-key' }],
      keptFileIds: new Set(['kept-file-id']),
      uploads: [{ file: newFile, name: 'headshot_2' }],
      trpcClient: client as never,
      includePreviews: true,
    })

    expect(result).toEqual({ keys: ['kept-key', 'original-key'] })
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(1, {
      contentId: 'content-id',
      mimetype: 'image/png',
      bucket: 'content',
      filename: 'headshot_2',
      extension: 'png',
    })
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(2, {
      contentId: 'content-id',
      mimetype: 'image/jpeg',
      filename: 'headshot_2',
      extension: 'png',
      bucket: 'preview',
    })
    expect(mocks.uploadFileToBucket).toHaveBeenNthCalledWith(2, preview, 'preview-url', expect.any(Function))
    expect(mocks.createImagePreview).toHaveBeenCalledWith(newFile, { withWatermark: true })
    expect(registerContentFile).toHaveBeenCalledWith({
      contentId: 'content-id',
      key: 'original-key',
      bucket: 'content',
      filename: 'headshot_2.png',
      mimetype: 'image/png',
      label: 'headshot_2.png',
    })
  })

  it('mints content with the requested prices', async () => {
    const blockchainService = { mintWithPrices: vi.fn().mockResolvedValue('token-id') }
    const service = createService(blockchainService)

    const result = await service.mintContent({ oneTimePrice: 5 })

    expect(result).toBe('token-id')
    expect(blockchainService.mintWithPrices).toHaveBeenCalledWith({ oneTimePrice: 5 })
  })

  it('updates on-chain content prices for the given token', async () => {
    const blockchainService = {
      updateContentPrices: vi.fn().mockResolvedValue(undefined),
    }
    const service = createService(blockchainService)

    await service.updateContentPrices({
      tokenId: 'token-id',
      prices: { oneTimePrice: 5, lifetimePrice: 10 },
    })

    expect(blockchainService.updateContentPrices).toHaveBeenCalledWith('token-id', {
      oneTimePrice: 5,
      lifetimePrice: 10,
    })
  })

  it('finalizes content as active with metadata and token id', async () => {
    const { client } = createTrpcClient()
    const service = createService()

    await service.finalizeContent({
      contentId: 'content-id',
      tokenId: 'token-id',
      metadata: { type: 'likeness' },
      trpcClient: client as never,
    })

    expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledWith({
      contentId: 'content-id',
      metadata: { type: 'likeness' },
      tokenId: 'token-id',
      status: STATUS.ACTIVE,
    })
  })

  it('updates content metadata with optional status and token id', async () => {
    const { client } = createTrpcClient()
    const service = createService()

    await service.updateContentMetadata({
      contentId: 'content-id',
      tokenId: 'token-id',
      status: STATUS.DRAFT,
      metadata: { type: 'likeness' },
      trpcClient: client as never,
    })

    expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledWith({
      contentId: 'content-id',
      metadata: { type: 'likeness' },
      tokenId: 'token-id',
      status: STATUS.DRAFT,
    })
  })

  it('passes tags to updateContentMetadata when provided', async () => {
    const { client } = createTrpcClient()
    const service = createService()

    await service.updateContentMetadata({
      contentId: 'content-id',
      metadata: { type: 'location', name: 'Citi Field' },
      tags: ['Baseball'],
      trpcClient: client as never,
    })

    expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledWith({
      contentId: 'content-id',
      metadata: { type: 'location', name: 'Citi Field' },
      tags: ['Baseball'],
    })
  })

  it('updates content status without sending metadata', async () => {
    const { client } = createTrpcClient()
    const service = createService()

    await service.updateContentMetadata({
      contentId: 'content-id',
      status: STATUS.SALE_DISABLED,
      trpcClient: client as never,
    })

    expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledWith({
      contentId: 'content-id',
      status: STATUS.SALE_DISABLED,
    })
  })

  it('saves token metadata with the default image', async () => {
    const { client } = createTrpcClient()
    const service = createService()

    await service.saveMetadata({
      tokenId: 'token-id',
      title: 'Title',
      description: 'Description',
      keys: ['content-key'],
      trpcClient: client as never,
    })

    expect(client.contents.uploadTokenMetadata.mutate).toHaveBeenCalledWith({
      tokenId: 'token-id',
      metadata: {
        title: 'Title',
        description: 'Description',
        keys: ['content-key'],
        image: 'https://example.com/default.png',
      },
    })
  })

  it('registers the draft for the owner when ownerId is given', async () => {
    const original = new File(['original'], 'location.jpg', { type: 'image/jpeg' })
    const { client } = createTrpcClient()
    const service = createService()

    await service.saveDraftContent({
      uploads: [{ file: original, name: 'location' }],
      metadata: { type: 'location' },
      ownerId: 'owner-id',
      trpcClient: client as never,
      includePreviews: false,
    })

    expect(client.contents.registerContent.mutate).toHaveBeenCalledWith({
      metadata: { type: 'location' },
      ownerId: 'owner-id',
    })
  })

  describe('mintAndPublish', () => {
    const owner = { id: 'owner-id', title: 'Owner', evmAddress: '0xOwner' }

    it('mints and activates content for the current user', async () => {
      const { client } = createTrpcClient()
      const blockchainService = {
        mintWithPrices: vi.fn().mockResolvedValue('token-id'),
        transferToken: vi.fn(),
      }
      const service = createService(blockchainService)
      const onPhase = vi.fn()

      const tokenId = await service.mintAndPublish({
        prices: { oneTimePrice: 5 },
        contentId: 'content-id',
        metadata: { type: 'works' },
        trpcClient: client as never,
        onPhase,
      })

      expect(tokenId).toBe('token-id')
      expect(blockchainService.transferToken).not.toHaveBeenCalled()
      expect(onPhase.mock.calls.map(([phase]) => phase)).toEqual(['minting', 'finalizing'])
      expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledExactlyOnceWith({
        contentId: 'content-id',
        metadata: { type: 'works' },
        tokenId: 'token-id',
        status: STATUS.ACTIVE,
      })
    })

    it('stores the token, transfers it to the owner and only then activates the content', async () => {
      const { client } = createTrpcClient()
      const blockchainService = {
        mintWithPrices: vi.fn().mockResolvedValue('token-id'),
        getTokenOwner: vi.fn().mockResolvedValue('0xMe'),
        transferToken: vi.fn().mockResolvedValue(undefined),
      }
      const service = createService(blockchainService)
      const onPhase = vi.fn()

      await service.mintAndPublish({
        prices: { oneTimePrice: 5 },
        contentId: 'content-id',
        metadata: { type: 'works' },
        owner,
        trpcClient: client as never,
        onPhase,
      })

      const updates = client.contents.updateContentMetadata.mutate.mock.calls.map(([input]) => input)
      expect(updates).toEqual([
        { contentId: 'content-id', tokenId: 'token-id' },
        { contentId: 'content-id', metadata: { type: 'works' }, tokenId: 'token-id', status: STATUS.ACTIVE },
      ])
      expect(blockchainService.transferToken).toHaveBeenCalledWith('token-id', '0xOwner')
      expect(blockchainService.transferToken.mock.invocationCallOrder[0]).toBeLessThan(
        client.contents.updateContentMetadata.mutate.mock.invocationCallOrder[1],
      )
      expect(onPhase.mock.calls.map(([phase]) => phase)).toEqual(['minting', 'transferring', 'finalizing'])
    })

    it('keeps the content as a draft when the transfer fails', async () => {
      const { client } = createTrpcClient()
      const blockchainService = {
        mintWithPrices: vi.fn().mockResolvedValue('token-id'),
        getTokenOwner: vi.fn().mockResolvedValue('0xMe'),
        transferToken: vi.fn().mockRejectedValue(new Error('transfer failed')),
      }
      const service = createService(blockchainService)

      const act = () =>
        service.mintAndPublish({
          prices: { oneTimePrice: 5 },
          contentId: 'content-id',
          metadata: { type: 'works' },
          owner,
          trpcClient: client as never,
        })

      await expect(act()).rejects.toThrow('transfer failed')
      expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledExactlyOnceWith({
        contentId: 'content-id',
        tokenId: 'token-id',
      })
    })
  })

  describe('publishMinted', () => {
    const owner = { id: 'owner-id', title: 'Owner', evmAddress: '0xOwner' }

    it('transfers a token still held by the creator, then activates the content', async () => {
      const { client } = createTrpcClient()
      const blockchainService = {
        getTokenOwner: vi.fn().mockResolvedValue('0xMe'),
        transferToken: vi.fn().mockResolvedValue(undefined),
      }
      const service = createService(blockchainService)
      const onPhase = vi.fn()

      await service.publishMinted({
        contentId: 'content-id',
        tokenId: 'token-id',
        owner,
        trpcClient: client as never,
        onPhase,
      })

      expect(blockchainService.transferToken).toHaveBeenCalledWith('token-id', '0xOwner')
      expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledExactlyOnceWith({
        contentId: 'content-id',
        tokenId: 'token-id',
        status: STATUS.ACTIVE,
      })
      expect(onPhase.mock.calls.map(([phase]) => phase)).toEqual(['transferring', 'finalizing'])
    })

    it('only activates when the owner already holds the token', async () => {
      const { client } = createTrpcClient()
      const blockchainService = {
        getTokenOwner: vi.fn().mockResolvedValue('0xowner'),
        transferToken: vi.fn(),
      }
      const service = createService(blockchainService)

      await service.publishMinted({ contentId: 'content-id', tokenId: 'token-id', owner, trpcClient: client as never })

      expect(blockchainService.transferToken).not.toHaveBeenCalled()
      expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ tokenId: 'token-id', status: STATUS.ACTIVE }),
      )
    })

    it('activates the owner’s own draft without touching the chain', async () => {
      const { client } = createTrpcClient()
      const blockchainService = { getTokenOwner: vi.fn(), transferToken: vi.fn() }
      const service = createService(blockchainService)
      const onPhase = vi.fn()

      await service.publishMinted({
        contentId: 'content-id',
        tokenId: 'token-id',
        owner: null,
        trpcClient: client as never,
        onPhase,
      })

      expect(blockchainService.getTokenOwner).not.toHaveBeenCalled()
      expect(client.contents.updateContentMetadata.mutate).toHaveBeenCalledOnce()
      expect(onPhase.mock.calls.map(([phase]) => phase)).toEqual(['finalizing'])
    })
  })

  describe('transferToOwner', () => {
    it('skips the transfer when the owner already holds the token', async () => {
      const blockchainService = {
        getTokenOwner: vi.fn().mockResolvedValue('0xowner'),
        transferToken: vi.fn(),
      }
      const service = createService(blockchainService)

      await service.transferToOwner({ tokenId: 'token-id', owner: { id: 'o', title: 'Owner', evmAddress: '0xOWNER' } })

      expect(blockchainService.transferToken).not.toHaveBeenCalled()
    })

    it('rejects when the owner has no wallet address', async () => {
      const blockchainService = { getTokenOwner: vi.fn(), transferToken: vi.fn() }
      const service = createService(blockchainService)

      const act = () => service.transferToOwner({ tokenId: 'token-id', owner: { id: 'o', title: 'Owner' } })

      await expect(act()).rejects.toThrow('Owner has no wallet address yet')
      expect(blockchainService.transferToken).not.toHaveBeenCalled()
    })
  })

  describe('uploadPreviewImage', () => {
    it('uploads a watermarked preview file and registers it with the preview bucket', async () => {
      const file = new File(['data'], 'photo.png', { type: 'image/png' })
      const watermarked = new File(['watermarked'], 'photo.png', { type: 'image/png' })
      mocks.createImagePreview.mockResolvedValue(watermarked)
      const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
      const service = createService()

      await service.uploadPreviewImage({
        contentId: 'content-id',
        file,
        filename: 'preview',
        trpcClient: client as never,
      })

      expect(mocks.createImagePreview).toHaveBeenCalledWith(file)
      expect(createContentFileUploadUrl).toHaveBeenCalledWith({
        contentId: 'content-id',
        mimetype: 'image/png',
        bucket: 'preview',
        filename: 'preview',
        extension: 'png',
      })
      expect(mocks.uploadFileToBucket).toHaveBeenCalledWith(watermarked, 'original-url', undefined)
      expect(registerContentFile).toHaveBeenCalledWith({
        contentId: 'content-id',
        key: 'original-key',
        bucket: 'preview',
        filename: 'preview.png',
        mimetype: 'image/png',
        label: 'preview.png',
      })
    })

    it('propagates upload errors', async () => {
      const file = new File(['data'], 'photo.png', { type: 'image/png' })
      const watermarked = new File(['watermarked'], 'photo.png', { type: 'image/png' })
      mocks.createImagePreview.mockResolvedValue(watermarked)
      const { client } = createTrpcClient()
      mocks.uploadFileToBucket.mockRejectedValueOnce(new Error('network'))
      const service = createService()

      const act = () =>
        service.uploadPreviewImage({
          contentId: 'content-id',
          file,
          filename: 'preview',
          trpcClient: client as never,
        })

      await expect(act()).rejects.toThrow('network')
    })

    it('propagates preview creation failures without uploading anything', async () => {
      const file = new File(['data'], 'photo.png', { type: 'image/png' })
      mocks.createImagePreview.mockRejectedValue(new Error('watermark failed'))
      const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
      const service = createService()

      const act = () =>
        service.uploadPreviewImage({
          contentId: 'content-id',
          file,
          filename: 'preview',
          trpcClient: client as never,
        })

      await expect(act()).rejects.toThrow('watermark failed')
      expect(createContentFileUploadUrl).not.toHaveBeenCalled()
      expect(mocks.uploadFileToBucket).not.toHaveBeenCalled()
      expect(registerContentFile).not.toHaveBeenCalled()
    })

    it('handles filename with existing extension without duplicating it', async () => {
      const file = new File(['data'], 'photo.gif', { type: 'image/gif' })
      const watermarked = new File(['watermarked'], 'photo.gif', { type: 'image/gif' })
      mocks.createImagePreview.mockResolvedValue(watermarked)
      const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
      const service = createService()

      await service.uploadPreviewImage({
        contentId: 'content-id',
        file,
        filename: 'preview.gif',
        trpcClient: client as never,
      })

      expect(createContentFileUploadUrl).toHaveBeenCalledWith({
        contentId: 'content-id',
        mimetype: 'image/gif',
        bucket: 'preview',
        filename: 'preview',
        extension: 'gif',
      })
      expect(registerContentFile).toHaveBeenCalledWith({
        contentId: 'content-id',
        key: 'original-key',
        bucket: 'preview',
        filename: 'preview.gif',
        mimetype: 'image/gif',
        label: 'preview.gif',
      })
    })

    it('handles filename without extension', async () => {
      const file = new File(['data'], 'photo.webp', { type: 'image/webp' })
      const watermarked = new File(['watermarked'], 'photo.webp', { type: 'image/webp' })
      mocks.createImagePreview.mockResolvedValue(watermarked)
      const { client, registerContentFile } = createTrpcClient()
      const service = createService()

      await service.uploadPreviewImage({
        contentId: 'content-id',
        file,
        filename: 'preview',
        trpcClient: client as never,
      })

      expect(registerContentFile).toHaveBeenCalledWith({
        contentId: 'content-id',
        key: 'original-key',
        bucket: 'preview',
        filename: 'preview.webp',
        mimetype: 'image/webp',
        label: 'preview.webp',
      })
    })

    it('registers basename only when the file has no extension', async () => {
      const file = new File(['data'], 'photo', { type: 'image/png' })
      const watermarked = new File(['watermarked'], 'photo', { type: 'image/png' })
      mocks.createImagePreview.mockResolvedValue(watermarked)
      const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
      const service = createService()

      await service.uploadPreviewImage({
        contentId: 'content-id',
        file,
        filename: 'preview',
        trpcClient: client as never,
      })

      expect(createContentFileUploadUrl).toHaveBeenCalledWith({
        contentId: 'content-id',
        mimetype: 'image/png',
        bucket: 'preview',
        filename: 'preview',
        extension: '',
      })
      expect(registerContentFile).toHaveBeenCalledWith({
        contentId: 'content-id',
        key: 'original-key',
        bucket: 'preview',
        filename: 'preview',
        mimetype: 'image/png',
        label: 'preview',
      })
    })
  })

  it('stores identical Lyrics bytes in private content and public sample objects, keeping only private keys for purchase', async () => {
    const original = new File(['full lyrics'], 'irregardless.txt', { type: 'text/plain' })
    const { client, createContentFileUploadUrl, registerContentFile } = createTrpcClient()
    const service = createService()

    const { contentId, keys } = await service.saveDraftContent({
      uploads: [{ file: original, name: 'work_1' }],
      metadata: { type: 'works', contentType: 'Lyrics' },
      trpcClient: client as never,
      includePreviews: false,
    })
    const samples = await syncWorkSample({
      source: original,
      contentId,
      trpcClient: client as never,
      uploadService: service,
    })

    expect(keys).toEqual(['original-key'])
    expect(samples).toEqual(['sample.txt'])
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ bucket: 'content', filename: 'work_1', extension: 'txt' }),
    )
    expect(createContentFileUploadUrl).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ bucket: 'preview', filename: 'sample', extension: 'txt' }),
    )
    expect(mocks.uploadFileToBucket.mock.calls.slice(-2).map(([file]) => file)).toEqual([original, original])
    expect(registerContentFile).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ bucket: 'preview', filename: 'sample.txt' }),
    )
  })
})
