import type { TRPCClient, AppRouter, RouterOutputs } from '@repo/trpc/client'

export type TPublisherInvite = RouterOutputs['publisherInvites']['getInvite']
export type TSentPublisherInvite = RouterOutputs['publisherInvites']['getSentInvites'][number]

export async function sendPublisherInvite(trpcClient: TRPCClient<AppRouter>, email: string) {
  return await trpcClient.publisherInvites.sendInvite.mutate({ email })
}

export async function fetchSentPublisherInvites(trpcClient: TRPCClient<AppRouter>) {
  return await trpcClient.publisherInvites.getSentInvites.query()
}

export async function resendPublisherInvite(trpcClient: TRPCClient<AppRouter>, id: string) {
  return await trpcClient.publisherInvites.resendInvite.mutate({ id })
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
