import { describe, expect, it, vi } from 'vitest'

vi.mock('@repo/ui-components', () => ({ notify: vi.fn(), ToastType: { FAIL: 'fail' } }))

import { fetchPublisherTitles } from './publisher'

const createTrpcClient = (query: ReturnType<typeof vi.fn>) => ({ publishers: { getPublisher: { query } } }) as never

describe('fetchPublisherTitles', () => {
  it('queries each publisher once and maps sub to title', async () => {
    const query = vi.fn(async ({ sub }: { sub: string }) => ({ title: `Title ${sub}` }))
    const trpcClient = createTrpcClient(query)

    const titles = await fetchPublisherTitles(trpcClient, ['a', 'b', 'a'])

    expect(query).toHaveBeenCalledTimes(2)
    expect(Object.fromEntries(titles)).toEqual({ a: 'Title a', b: 'Title b' })
  })

  it('maps a publisher that cannot be loaded to an empty title', async () => {
    const query = vi.fn().mockRejectedValue(new Error('not found'))
    const trpcClient = createTrpcClient(query)

    const titles = await fetchPublisherTitles(trpcClient, ['missing'])

    expect(titles.get('missing')).toBe('')
  })
})
