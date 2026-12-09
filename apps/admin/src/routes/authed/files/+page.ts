import { authStore } from '$lib'
import { configStore, ContractName } from '$lib/stores/config.svelte'
import { fetchPublisherTitles } from '$lib/services/publisher'
import { canEditContent } from '$lib/helpers/content-access'
import { createClient } from '@repo/trpc/client'

const PAGE_LIMIT = '100'

export const load = async () => {
  const trpcClient = createClient({
    trpcUrl: import.meta.env.VITE_TRPC_URL || 'http://localhost:8060/trpc',
    getAccessTokenFn: () => authStore.state.accessToken!,
  })
  const config = await trpcClient.contents.config.query()
  configStore.set(config)

  const sub = (await authStore.getSubFromToken()) ?? undefined
  const contractAddress = configStore.getContractAddress(ContractName.CONTENT_NFT)
  const findAllContent = async (filter: { sub?: string; createdBySub?: string }) => {
    const items = []
    let cursor: string | undefined
    do {
      const page = await trpcClient.contents.findContent.query({
        ...filter,
        contractAddress,
        limit: PAGE_LIMIT,
        ...(cursor ? { cursor } : {}),
      })
      items.push(...page.items)
      cursor = page.cursor.next ?? undefined
    } while (cursor)
    return items
  }

  const [ownItems, publishedForOthers] = await Promise.all([
    findAllContent({ sub }),
    sub ? findAllContent({ createdBySub: sub }).catch(() => []) : [],
  ])

  const ownItemIds = new Set(ownItems.map((item) => item.id))
  const allItems = [...ownItems, ...publishedForOthers.filter((item) => !ownItemIds.has(item.id))]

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

  return { items }
}
