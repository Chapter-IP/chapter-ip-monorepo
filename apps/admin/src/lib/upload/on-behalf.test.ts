import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  publisherStore: { sub: 'me' },
  trustingPublishersStore: { ready: vi.fn(), findBySub: vi.fn() },
}))

vi.mock('$lib/stores/publisher.svelte', () => ({ publisherStore: mocks.publisherStore }))
vi.mock('$lib/stores/trusting-publishers.svelte', () => ({ trustingPublishersStore: mocks.trustingPublishersStore }))

import { getOnBehalfOwner, isOwnedByCurrentUser } from './on-behalf'

describe('isOwnedByCurrentUser', () => {
  it.each([
    ['me', true],
    [undefined, true],
    ['someone-else', false],
  ])('returns %s → %s', (contentSub, expected) => {
    const sub = contentSub

    const owned = isOwnedByCurrentUser(sub)

    expect(owned).toBe(expected)
  })
})

describe('getOnBehalfOwner', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.trustingPublishersStore.ready.mockResolvedValue(undefined)
  })

  it('returns null for content owned by the current user', async () => {
    const contentSub = 'me'

    const owner = await getOnBehalfOwner(contentSub)

    expect(owner).toBeNull()
    expect(mocks.trustingPublishersStore.findBySub).not.toHaveBeenCalled()
  })

  it('returns the trusting publisher that owns the content', async () => {
    const publisher = { id: 'owner-id', sub: 'owner', title: 'Owner', evmAddress: '0xOwner' }
    mocks.trustingPublishersStore.findBySub.mockReturnValue(publisher)

    const owner = await getOnBehalfOwner('owner')

    expect(owner).toBe(publisher)
    expect(mocks.trustingPublishersStore.ready).toHaveBeenCalledBefore(mocks.trustingPublishersStore.findBySub)
  })

  it('rejects when the owner no longer trusts the current user', async () => {
    mocks.trustingPublishersStore.findBySub.mockReturnValue(undefined)

    const act = () => getOnBehalfOwner('owner')

    await expect(act()).rejects.toThrow('This content belongs to a publisher who no longer trusts you')
  })
})
