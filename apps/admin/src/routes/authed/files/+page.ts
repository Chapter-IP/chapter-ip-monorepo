import { authStore } from '$lib'
import { configStore, ContractName } from '$lib/stores/config.svelte'
import { fetchPublisherTitles } from '$lib/services/publisher'
import { canEditContent } from '$lib/helpers/content-access'
import { createClient } from '@repo/trpc/client'

export const load = async () => {
  const trpcClient = createClient({
    trpcUrl: import.meta.env.VITE_TRPC_URL || 'http://localhost:8060/trpc',
    getAccessTokenFn: () => authStore.state.accessToken!,
  })
  const config = await trpcClient.contents.config.query()
  configStore.set(config)

  const sub = (await authStore.getSubFromToken()) ?? undefined
  const contractAddress = configStore.getContractAddress(ContractName.CONTENT_NFT)
  const [paginatedResponse, publishedForOthers] = await Promise.all([
    trpcClient.contents.findContent.query({ sub, contractAddress }),
    sub ? trpcClient.contents.findContent.query({ createdBySub: sub, contractAddress }).catch(() => null) : null,
  ])

  const ownItemIds = new Set(paginatedResponse.items.map((item) => item.id))
  const allItems = [
    ...paginatedResponse.items,
    ...(publishedForOthers?.items ?? []).filter((item) => !ownItemIds.has(item.id)),
  ]

  const publishedForSub = (item: (typeof allItems)[number]) => (item.sub !== sub ? item.sub : undefined)
  const publishedBySub = (item: (typeof allItems)[number]) =>
    item.sub === sub && item.createdBySub && item.createdBySub !== sub ? item.createdBySub : undefined

  const titleBySub = await fetchPublisherTitles(
    trpcClient,
    allItems.flatMap((item) => [publishedForSub(item), publishedBySub(item)].filter((s) => s !== undefined)),
  )

  const items = await Promise.all(
    allItems.map(async (item) => {
      const forSub = publishedForSub(item)
      const bySub = publishedBySub(item)
      return {
        ...item,
        statistic: item.tokenId
          ? await trpcClient.contents.getContentStatistic.query({ tokenId: item.tokenId })
          : undefined,
        publishedFor: forSub ? titleBySub.get(forSub) || 'another publisher' : undefined,
        accessRevoked: forSub ? !(await canEditContent(forSub)) : false,
        publishedBy: bySub ? titleBySub.get(bySub) || 'a trusted person' : undefined,
      }
    }),
  )

  return { ...paginatedResponse, items }
}
