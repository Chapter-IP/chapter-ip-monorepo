<script lang="ts">
  import ChevronDownIcon from '$lib/components/icons/ChevronDownIcon.svelte'
  import PublisherAvatar from '$lib/components/PublisherAvatar.svelte'
  import { publisherStore } from '$lib/stores/publisher.svelte'
  import { publishAsStore } from '$lib/stores/publish-as.svelte'
  import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'

  let { disabled = false }: { disabled?: boolean } = $props()

  const owner = $derived(publishAsStore.owner)
</script>

{#if trustingPublishersStore.items.length}
  <div class="mt-6 max-w-137.5 rounded-lg border border-[#e6e0da] bg-white p-4">
    <label class="block space-y-2">
      <span class="block text-sm text-[#72717b]">Publish as</span>
      <div class="relative w-full">
        <select
          bind:value={publishAsStore.ownerId}
          {disabled}
          class="w-full h-11.75 appearance-none rounded border border-[#ddd] bg-white px-6.25 pr-10 text-sm font-medium text-[#72717b] transition-shadow focus:border-primary focus:outline-none focus:shadow-[0_3px_6px_0_rgba(0,0,0,0.16)] disabled:cursor-not-allowed disabled:opacity-70"
        >
          <option value="">Myself{publisherStore.title ? ` (${publisherStore.title})` : ''}</option>
          {#each trustingPublishersStore.items as publisher (publisher.id)}
            <option value={publisher.id} disabled={!publisher.evmAddress}>
              {publisher.title || 'Untitled publisher'}{publisher.evmAddress ? '' : ' — no wallet yet'}
            </option>
          {/each}
        </select>
        <ChevronDownIcon color="#72717b" class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
      </div>
    </label>

    {#if owner}
      <p class="mt-3 flex items-center gap-2 text-xs text-[#69656d]">
        <PublisherAvatar title={owner.title} />
        <span>
          You will mint the token and it will be transferred to <b class="text-dark">{owner.title}</b>. The content will
          be owned by them.
        </span>
      </p>
    {/if}
  </div>
{/if}
