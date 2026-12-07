import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  publisherStore: { sub: 'me' },
  trustingPublishersStore: { ready: vi.fn(), findBySub: vi.fn() },
  getContentById: vi.fn(),
}))

vi.mock('$lib/stores/publisher.svelte', () => ({ publisherStore: mocks.publisherStore }))
vi.mock('$lib/stores/trusting-publishers.svelte', () => ({ trustingPublishersStore: mocks.trustingPublishersStore }))
vi.mock('$lib/stores/trpc-client', () => ({
  getTrpcClient: () => ({ contents: { getContentById: { query: mocks.getContentById } } }),
}))

import { ACCESS_REVOKED_MESSAGE, canEditContent, loadEditableContent } from './content-access'

const trpcError = (code: string) => Object.assign(new Error(code), { data: { code } })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.trustingPublishersStore.ready.mockResolvedValue(undefined)
})

describe('canEditContent', () => {
  it('allows the content owner', async () => {
    const contentSub = 'me'

    const allowed = await canEditContent(contentSub)

    expect(allowed).toBe(true)
    expect(mocks.trustingPublishersStore.findBySub).not.toHaveBeenCalled()
  })

  it('allows a trusted person of the owner', async () => {
    mocks.trustingPublishersStore.findBySub.mockReturnValue({ id: 'owner-id', sub: 'owner' })

    const allowed = await canEditContent('owner')

    expect(allowed).toBe(true)
  })

  it('denies when the owner no longer trusts the current user', async () => {
    mocks.trustingPublishersStore.findBySub.mockReturnValue(undefined)

    const allowed = await canEditContent('owner')

    expect(allowed).toBe(false)
  })
})

describe('loadEditableContent', () => {
  it('returns the content with its files', async () => {
    const content = { id: 'c1', sub: 'me' }
    mocks.getContentById.mockResolvedValue(content)
    const loadFiles = vi.fn().mockResolvedValue(['file'])

    const result = await loadEditableContent('c1', loadFiles)

    expect(result).toEqual({ content, files: ['file'] })
    expect(loadFiles).toHaveBeenCalledWith(content, expect.anything())
  })

  it('throws 403 with a revoked-access message when trust was removed', async () => {
    mocks.getContentById.mockResolvedValue({ id: 'c1', sub: 'owner', createdBySub: 'me' })
    mocks.trustingPublishersStore.findBySub.mockReturnValue(undefined)
    const loadFiles = vi.fn()

    const act = () => loadEditableContent('c1', loadFiles)

    await expect(act()).rejects.toMatchObject({ status: 403, body: { message: ACCESS_REVOKED_MESSAGE } })
    expect(loadFiles).not.toHaveBeenCalled()
  })

  it.each([
    ['NOT_FOUND', 404],
    ['FORBIDDEN', 403],
    ['UNAUTHORIZED', 403],
  ])('maps tRPC %s to a %i page error', async (code, status) => {
    mocks.getContentById.mockResolvedValue({ id: 'c1', sub: 'me' })
    const loadFiles = vi.fn().mockRejectedValue(trpcError(code))

    const act = () => loadEditableContent('c1', loadFiles)

    await expect(act()).rejects.toMatchObject({ status })
  })

  it('rethrows unknown errors unchanged', async () => {
    const failure = new Error('network down')
    mocks.getContentById.mockRejectedValue(failure)

    const act = () => loadEditableContent('c1', vi.fn())

    await expect(act()).rejects.toBe(failure)
  })
})
