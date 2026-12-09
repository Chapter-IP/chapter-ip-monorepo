import type { TRPCClient, AppRouter, RouterOutputs } from '@repo/trpc/client'

export type TPublisherInvite = RouterOutputs['publisherInvites']['getInvite']

export async function sendPublisherInvite(trpcClient: TRPCClient<AppRouter>, email: string) {
  return await trpcClient.publisherInvites.sendInvite.mutate({ email })
}

export async function getPublisherInvite(trpcClient: TRPCClient<AppRouter>, token: string) {
  return await trpcClient.publisherInvites.getInvite.query({ token })
}

export async function acceptPublisherInvite(trpcClient: TRPCClient<AppRouter>, token: string) {
  return await trpcClient.publisherInvites.acceptInvite.mutate({ token })
}

export async function declinePublisherInvite(trpcClient: TRPCClient<AppRouter>, token: string) {
  return await trpcClient.publisherInvites.declineInvite.mutate({ token })
}
