import { publisherStore } from '$lib/stores/publisher.svelte'
import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'
import type { ContentOwner } from './upload.service'

/**
 * Returns the publisher who owns the content when the current user edits it as a trusted person,
 * or `null` when the content belongs to the current user.
 */
export async function getOnBehalfOwner(contentSub: string | undefined): Promise<ContentOwner | null> {
  if (!contentSub || contentSub === publisherStore.sub) return null
  await trustingPublishersStore.ready()
  const publisher = trustingPublishersStore.findBySub(contentSub)
  if (!publisher) {
    throw new Error('This content belongs to a publisher who no longer trusts you')
  }
  return { id: publisher.id, title: publisher.title, evmAddress: publisher.evmAddress }
}

export function isOwnedByCurrentUser(contentSub: string | undefined) {
  return !contentSub || contentSub === publisherStore.sub
}
