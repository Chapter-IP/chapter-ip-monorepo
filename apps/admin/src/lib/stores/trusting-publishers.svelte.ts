import type { TRPCClient, AppRouter } from '@repo/trpc/client'
import { fetchTrustingPublishers, type TTrustingPublisher } from '$lib/services/publisher'

class TrustingPublishersStore {
  items = $state<TTrustingPublisher[]>([])
  private pending: Promise<void> = Promise.resolve()

  load(trpcClient: TRPCClient<AppRouter>) {
    this.pending = fetchTrustingPublishers(trpcClient)
      .then((items) => {
        this.items = items
      })
      .catch((error: unknown) => {
        console.error('Failed to load trusting publishers', error)
        this.items = []
      })
    return this.pending
  }

  async ready() {
    await this.pending
  }

  findById(id: string | undefined) {
    return id ? this.items.find((publisher) => publisher.id === id) : undefined
  }

  findBySub(sub: string | undefined) {
    return sub ? this.items.find((publisher) => publisher.sub === sub) : undefined
  }
}

export const trustingPublishersStore = new TrustingPublishersStore()
