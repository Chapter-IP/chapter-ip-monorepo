import type { TRPCClient, AppRouter } from '@repo/trpc/client'
import { fetchTrustingPublishers, type TTrustingPublisher } from '$lib/services/publisher'

/** Publishers who added the current user to their trusted persons (i.e. the user may publish on their behalf). */
class TrustingPublishersStore {
  items = $state<TTrustingPublisher[]>([])
  loaded = $state(false)
  private pending: Promise<void> | null = null

  load(trpcClient: TRPCClient<AppRouter>) {
    this.pending = this.fetch(trpcClient)
    return this.pending
  }

  /** Resolves once the initial load (started in the authed layout) has finished. */
  async ready() {
    await this.pending
  }

  private async fetch(trpcClient: TRPCClient<AppRouter>) {
    try {
      this.items = await fetchTrustingPublishers(trpcClient)
    } catch (error) {
      console.error('Failed to load trusting publishers', error)
      this.items = []
    } finally {
      this.loaded = true
    }
  }

  findById(id: string | null | undefined) {
    if (!id) return undefined
    return this.items.find((p) => p.id === id)
  }

  findBySub(sub: string | null | undefined) {
    if (!sub) return undefined
    return this.items.find((p) => p.sub === sub)
  }
}

export const trustingPublishersStore = new TrustingPublishersStore()
