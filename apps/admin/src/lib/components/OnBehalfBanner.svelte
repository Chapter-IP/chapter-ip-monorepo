<script lang="ts">
  import { notify, ToastType } from '@repo/ui-components'
  import { getTrpcClient } from '$lib/stores/trpc-client'
  import { publisherStore } from '$lib/stores/publisher.svelte'
  import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'
  import type UploadService from '$lib/upload/upload.service'
  import { getOnBehalfOwner } from '$lib/upload/on-behalf'
  import { STATUS } from '@repo/content-types/content'

  type TContentInfo = {
    id: string
    sub: string
    createdBySub?: string
    tokenId?: string
    status: string
  }

  let { content, uploadService }: { content: TContentInfo; uploadService: UploadService } = $props()

  let ownerTitle = $state('')
  let creatorTitle = $state('')
  let transferPending = $state(false)
  let transferring = $state(false)

  const isOnBehalf = $derived(Boolean(publisherStore.sub) && content.sub !== publisherStore.sub)
  const isCreatedForMe = $derived(
    Boolean(content.createdBySub) && content.createdBySub !== publisherStore.sub && content.sub === publisherStore.sub,
  )

  async function getTitleBySub(sub: string) {
    await trustingPublishersStore.ready()
    const known = trustingPublishersStore.findBySub(sub)
    if (known) return known.title
    try {
      const publisher = await getTrpcClient().publishers.getPublisher.query({ sub })
      return publisher.title
    } catch {
      return ''
    }
  }

  $effect(() => {
    if (isOnBehalf) void getTitleBySub(content.sub).then((title) => (ownerTitle = title))
    if (isCreatedForMe && content.createdBySub) {
      void getTitleBySub(content.createdBySub).then((title) => (creatorTitle = title))
    }
  })

  $effect(() => {
    const { tokenId, status, createdBySub } = content
    if (!isOnBehalf || !tokenId || status !== STATUS.DRAFT || createdBySub !== publisherStore.sub) {
      transferPending = false
      return
    }
    uploadService
      .isTokenHeldByCurrentUser(tokenId)
      .then((held) => (transferPending = held))
      .catch(() => (transferPending = false))
  })

  async function finishTransfer() {
    if (!content.tokenId || transferring) return
    transferring = true
    try {
      const owner = await getOnBehalfOwner(content.sub)
      if (!owner) return
      await uploadService.transferToOwner({ tokenId: content.tokenId, owner })
      await uploadService.updateContentMetadata({
        contentId: content.id,
        status: STATUS.ACTIVE,
        trpcClient: getTrpcClient(),
      })
      notify(`Token transferred to ${owner.title}`, ToastType.SUCCESS)
      location.reload()
    } catch (error) {
      console.error('Failed to finish transfer', error)
      const message = error instanceof Error && error.message ? error.message : 'Failed to transfer token'
      notify(message, ToastType.FAIL)
    } finally {
      transferring = false
    }
  }
</script>

{#if isOnBehalf}
  <div class="mt-6 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-dark">
    <p>
      You are editing content owned by <b>{ownerTitle || 'another publisher'}</b>. On-chain license prices can only be
      changed by the owner.
    </p>
    {#if transferPending}
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <span class="text-[#69656d]">The token was minted but has not been transferred to the owner yet.</span>
        <button
          type="button"
          onclick={finishTransfer}
          disabled={transferring}
          class="inline-flex h-9 items-center justify-center rounded-sm bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-[#5a28ef] disabled:cursor-not-allowed disabled:bg-[#dedad7]"
        >
          {#if transferring}
            <span class="loading loading-spinner loading-xs"></span>
          {:else}
            Finish transfer
          {/if}
        </button>
      </div>
    {/if}
  </div>
{:else if isCreatedForMe}
  <div class="mt-6 rounded-lg border border-[#e6e0da] bg-white px-4 py-3 text-sm text-[#69656d]">
    Published on your behalf by <b class="text-dark">{creatorTitle || 'a trusted person'}</b>.
  </div>
{/if}
