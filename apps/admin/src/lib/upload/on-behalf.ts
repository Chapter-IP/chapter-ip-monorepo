import { publisherStore } from '$lib/stores/publisher.svelte'
import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'
import type { TContentOwner } from '$lib/services/publisher'

export function isOwnedByCurrentUser(contentSub: string | undefined) {
  return !contentSub || contentSub === publisherStore.sub
}

export async function getOnBehalfOwner(contentSub: string | undefined): Promise<TContentOwner | null> {
  if (isOwnedByCurrentUser(contentSub)) return null
  await trustingPublishersStore.ready()
  const owner = trustingPublishersStore.findBySub(contentSub)
  if (!owner) {
    throw new Error('This content belongs to a publisher who no longer trusts you')
  }
  return owner
}
