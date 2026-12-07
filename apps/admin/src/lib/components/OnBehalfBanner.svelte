<script lang="ts">
  import { notify, ToastType } from '@repo/ui-components'
  import type { RouterOutputs } from '@repo/trpc/client'
  import { STATUS } from '@repo/content-types/content'
  import { getTrpcClient } from '$lib/stores/trpc-client'
  import { publisherStore } from '$lib/stores/publisher.svelte'
  import { fetchPublisherTitles } from '$lib/services/publisher'
  import { getErrorMessage } from '$lib/helpers/error'
  import type UploadService from '$lib/upload/upload.service'
  import { getOnBehalfOwner, isOwnedByCurrentUser } from '$lib/upload/on-behalf'
  import PrimaryButton from './PrimaryButton.svelte'

  type TContent = Pick<
    RouterOutputs['contents']['getContentById'],
    'id' | 'sub' | 'createdBySub' | 'tokenId' | 'status'
  >

  let { content, uploadService }: { content: TContent; uploadService: UploadService } = $props()

  let titleBySub = $state(new Map<string, string>())
  let transferPending = $state(false)
  let transferring = $state(false)

  const isOnBehalf = $derived(!isOwnedByCurrentUser(content.sub))
  const creatorSub = $derived(
    !isOnBehalf && content.createdBySub && content.createdBySub !== publisherStore.sub
      ? content.createdBySub
      : undefined,
  )
  const ownerTitle = $derived(titleBySub.get(content.sub) || 'another publisher')
  const creatorTitle = $derived((creatorSub && titleBySub.get(creatorSub)) || 'a trusted person')

  $effect(() => {
    const subs = isOnBehalf ? [content.sub] : creatorSub ? [creatorSub] : []
    if (subs.length) void fetchPublisherTitles(getTrpcClient(), subs).then((titles) => (titleBySub = titles))
  })

  $effect(() => {
    const { tokenId, status, createdBySub } = content
    transferPending = false
    if (!isOnBehalf || !tokenId || status !== STATUS.DRAFT || createdBySub !== publisherStore.sub) return
    uploadService
      .isTokenHeldByCurrentUser(tokenId)
      .then((held) => (transferPending = held))
      .catch(() => (transferPending = false))
  })

  async function finishTransfer() {
    if (!content.tokenId) return
    transferring = true
    try {
      const owner = await getOnBehalfOwner(content.sub)
      if (!owner) return
      await uploadService.transferToOwner({ tokenId: content.tokenId, owner })
      await uploadService.finalizeContent({
        contentId: content.id,
        tokenId: content.tokenId,
        trpcClient: getTrpcClient(),
      })
      notify(`Token transferred to ${owner.title}`, ToastType.SUCCESS)
      location.reload()
    } catch (error) {
      console.error('Failed to finish transfer', error)
      notify(getErrorMessage(error, 'Failed to transfer token'), ToastType.FAIL)
    } finally {
      transferring = false
    }
  }
</script>

{#if isOnBehalf}
  <div class="mt-6 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-dark">
    <p>
      You are editing content owned by <b>{ownerTitle}</b>. On-chain license prices can only be changed by the owner.
    </p>
    {#if transferPending}
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <span class="text-[#69656d]">The token was minted but has not been transferred to the owner yet.</span>
        <PrimaryButton loading={transferring} onclick={finishTransfer}>Finish transfer</PrimaryButton>
      </div>
    {/if}
  </div>
{:else if creatorSub}
  <div class="mt-6 rounded-lg border border-[#e6e0da] bg-white px-4 py-3 text-sm text-[#69656d]">
    Published on your behalf by <b class="text-dark">{creatorTitle}</b>.
  </div>
{/if}
