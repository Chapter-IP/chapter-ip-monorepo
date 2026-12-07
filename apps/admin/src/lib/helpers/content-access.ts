import { error, isHttpError } from '@sveltejs/kit'
import type { AppRouter, RouterOutputs, TRPCClient } from '@repo/trpc/client'
import { getTrpcClient } from '$lib/stores/trpc-client'
import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'
import { isOwnedByCurrentUser } from '$lib/upload/on-behalf'

export type TEditableContent = RouterOutputs['contents']['getContentById']

export const ACCESS_REVOKED_MESSAGE =
  'You no longer have access to this content: its owner removed you from their trusted persons.'
const FORBIDDEN_MESSAGE = 'You do not have access to this content.'
const NOT_FOUND_MESSAGE = 'This content does not exist or has been deleted.'

export async function canEditContent(contentSub: string): Promise<boolean> {
  if (isOwnedByCurrentUser(contentSub)) return true
  await trustingPublishersStore.ready()
  return Boolean(trustingPublishersStore.findBySub(contentSub))
}

function getTrpcErrorCode(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null || !('data' in err)) return undefined
  const data = (err as { data?: { code?: unknown } }).data
  return typeof data?.code === 'string' ? data.code : undefined
}

function rethrowAsPageError(err: unknown): never {
  if (isHttpError(err)) throw err
  const code = getTrpcErrorCode(err)
  if (code === 'NOT_FOUND') error(404, NOT_FOUND_MESSAGE)
  if (code === 'FORBIDDEN' || code === 'UNAUTHORIZED') error(403, FORBIDDEN_MESSAGE)
  throw err
}

export async function loadEditableContent<TFiles>(
  id: string,
  loadFiles: (content: TEditableContent, trpcClient: TRPCClient<AppRouter>) => Promise<TFiles>,
): Promise<{ content: TEditableContent; files: TFiles }> {
  const trpcClient = getTrpcClient()
  try {
    const content = await trpcClient.contents.getContentById.query({ id })
    if (!(await canEditContent(content.sub))) {
      error(403, content.createdBySub ? ACCESS_REVOKED_MESSAGE : FORBIDDEN_MESSAGE)
    }
    return { content, files: await loadFiles(content, trpcClient) }
  } catch (err) {
    rethrowAsPageError(err)
  }
}
