import { authStore } from '$lib'
import { configStore, ContractName } from '$lib/stores/config.svelte'
import { createClient } from '@repo/trpc/client'
import type { TContentStatistic } from './types'

export const load = async (): Promise<{
  cursor: { next: string | null; current: string | null }
  items: {
    tokenId?: string
    id: string
    sub: string
    contractAddress: string
    createdAt: string
    updatedAt: string
    metadata?: Record<string, any> | undefined
    status: string
    createdBySub?: string
    statistic?: TContentStatistic
    /** Owner title when the current user published this content on behalf of another publisher. */
    publishedFor?: string
    /** Creator title when a trusted person published this content on behalf of the current user. */
    publishedBy?: string
  }[]
}> => {
  const trpcClient = createClient({
    trpcUrl: import.meta.env.VITE_TRPC_URL || 'http://localhost:8060/trpc',
    getAccessTokenFn: () => authStore.state.accessToken!,
  })
  const config = await trpcClient.contents.config.query()
  configStore.set(config)

  const subRaw = await authStore.getSubFromToken()
  const sub = subRaw ?? undefined
  const contractAddress = configStore.getContractAddress(ContractName.CONTENT_NFT)
  const [paginatedResponse, publishedForOthers] = await Promise.all([
    trpcClient.contents.findContent.query({ sub, contractAddress }),
    sub
      ? trpcClient.contents.findContent.query({ createdBySub: sub, contractAddress }).catch(() => ({ items: [] }))
      : Promise.resolve({ items: [] }),
  ])

  const ownItemIds = new Set(paginatedResponse.items.map((item) => item.id))
  const allItems = [...paginatedResponse.items, ...publishedForOthers.items.filter((item) => !ownItemIds.has(item.id))]

  // Resolve titles of the other side (owner or creator) once per publisher.
  const otherSubs = new Set(
    allItems.flatMap((item) =>
      item.sub !== sub ? [item.sub] : item.createdBySub && item.createdBySub !== sub ? [item.createdBySub] : [],
    ),
  )
  const titleBySub = new Map<string, string>()
  await Promise.all(
    [...otherSubs].map(async (otherSub) => {
      try {
        const publisher = await trpcClient.publishers.getPublisher.query({ sub: otherSub })
        titleBySub.set(otherSub, publisher.title)
      } catch {
        titleBySub.set(otherSub, '')
      }
    }),
  )

  const items = await Promise.all(
    allItems.map(async (item) => {
      const statistic = item.tokenId
        ? await trpcClient.contents.getContentStatistic.query({
            tokenId: item.tokenId,
          })
        : undefined

      const isForOther = item.sub !== sub
      const isByOther = !isForOther && Boolean(item.createdBySub) && item.createdBySub !== sub

      return {
        ...item,
        statistic,
        ...(isForOther && { publishedFor: titleBySub.get(item.sub) || 'another publisher' }),
        ...(isByOther && { publishedBy: titleBySub.get(item.createdBySub!) || 'a trusted person' }),
      }
    }),
  )

  return { ...paginatedResponse, items }
}
