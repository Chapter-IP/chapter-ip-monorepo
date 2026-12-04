import type { ContentOwner } from '$lib/upload/upload.service'
import { trustingPublishersStore } from './trusting-publishers.svelte'

/** "Publish as" choice of the content creation wizards. `ownerId === ''` means the current user. */
class PublishAsStore {
  ownerId = $state('')

  get owner(): ContentOwner | null {
    const publisher = trustingPublishersStore.findById(this.ownerId)
    if (!publisher) return null
    return { id: publisher.id, title: publisher.title, evmAddress: publisher.evmAddress }
  }

  reset() {
    this.ownerId = ''
  }
}

export const publishAsStore = new PublishAsStore()
