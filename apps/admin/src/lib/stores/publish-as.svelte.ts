import type { TContentOwner } from '$lib/services/publisher'
import { trustingPublishersStore } from './trusting-publishers.svelte'

class PublishAsStore {
  ownerId = $state('')

  get owner(): TContentOwner | null {
    return trustingPublishersStore.findById(this.ownerId) ?? null
  }

  reset() {
    this.ownerId = ''
  }
}

export const publishAsStore = new PublishAsStore()
