import { notify, ToastType } from '@repo/ui-components'
import type { TRPCClient, AppRouter, RouterOutputs } from '@repo/trpc/client'

export type TTrustedPerson = RouterOutputs['publishers']['getMyTrustedPersons'][number]
export type TTrustingPublisher = RouterOutputs['publishers']['getTrustingPublishers'][number]
export type TContentOwner = Pick<TTrustingPublisher, 'id' | 'title' | 'evmAddress'>

export async function savePublisher(trpcClient: TRPCClient<AppRouter>, publisherName: string, avatarUrl: string) {
  try {
    const publisher = await trpcClient.publishers.setPublisher.mutate({
      title: publisherName,
      avatarUrl,
    })
    return { success: true as const, publisher }
  } catch (error) {
    console.error(error)
    notify('Failed to save publisher', ToastType.FAIL)
    return { success: false as const, error }
  }
}

export async function saveTrustedPersons(trpcClient: TRPCClient<AppRouter>, title: string, publisherIds: string[]) {
  return await trpcClient.publishers.setPublisher.mutate({
    title,
    trustedPersonIds: publisherIds,
  })
}

export async function fetchMyTrustedPersons(trpcClient: TRPCClient<AppRouter>) {
  return await trpcClient.publishers.getMyTrustedPersons.query()
}

export async function fetchTrustingPublishers(trpcClient: TRPCClient<AppRouter>) {
  return await trpcClient.publishers.getTrustingPublishers.query()
}

export async function searchPublishers(trpcClient: TRPCClient<AppRouter>, title: string, limit = 8) {
  const { items } = await trpcClient.publishers.findPublishers.query({
    title,
    limit: String(limit),
    sort: 'title',
    order: 'asc',
  })
  return items
}

export async function fetchPublisherTitles(trpcClient: TRPCClient<AppRouter>, subs: Iterable<string>) {
  const uniqueSubs = [...new Set(subs)]
  const entries = await Promise.all(
    uniqueSubs.map(async (sub) => {
      try {
        const publisher = await trpcClient.publishers.getPublisher.query({ sub })
        return [sub, publisher.title] as const
      } catch {
        return [sub, ''] as const
      }
    }),
  )
  return new Map<string, string>(entries)
}
