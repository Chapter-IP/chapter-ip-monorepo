import { notify, ToastType } from '@repo/ui-components'
import type { TRPCClient, AppRouter } from '@repo/trpc/client'

export type TPublisherItem = Awaited<
  ReturnType<TRPCClient<AppRouter>['publishers']['findPublishers']['query']>
>['items'][number]

export type TTrustingPublisher = Awaited<
  ReturnType<TRPCClient<AppRouter>['publishers']['getTrustingPublishers']['query']>
>[number]

export async function savePublisher(trpcClient: TRPCClient<AppRouter>, publisherName: string, avatarUrl: string) {
  try {
    await trpcClient.publishers.setPublisher.mutate({
      title: publisherName,
      avatarUrl,
    })
    return { success: true }
  } catch (error) {
    console.error(error)
    notify('Failed to save publisher', ToastType.FAIL)
    return { success: false, error }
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
