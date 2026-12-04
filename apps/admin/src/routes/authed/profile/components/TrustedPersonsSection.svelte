<script lang="ts">
  import { onMount } from 'svelte'
  import { notify, ToastType } from '@repo/ui-components'
  import type { TRPCClient, AppRouter } from '@repo/trpc/client'
  import PublisherAvatar from '$lib/components/PublisherAvatar.svelte'
  import { publisherStore } from '$lib/stores/publisher.svelte'
  import {
    fetchMyTrustedPersons,
    saveTrustedPersons,
    searchPublishers,
    type TPublisherItem,
  } from '$lib/services/publisher'
  import ProfileCard from './ProfileCard.svelte'

  type TPerson = Pick<TPublisherItem, 'id' | 'sub' | 'title' | 'avatarUrl'>

  let { trpcClient }: { trpcClient: TRPCClient<AppRouter> } = $props()

  let selected = $state<TPerson[]>([])
  let savedIds = $state<string[]>([])
  let loading = $state(true)
  let saving = $state(false)

  let query = $state('')
  let results = $state<TPerson[]>([])
  let searching = $state(false)
  let dropdownOpen = $state(false)
  let highlighted = $state(0)
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  let searchSeq = 0

  const hasPublisher = $derived(Boolean(publisherStore.id))
  const selectedIds = $derived(selected.map((p) => p.id))
  const hasChanges = $derived(
    selectedIds.length !== savedIds.length || selectedIds.some((id) => !savedIds.includes(id)),
  )
  const visibleResults = $derived(results.filter((p) => p.sub !== publisherStore.sub && !selectedIds.includes(p.id)))

  onMount(async () => {
    try {
      const persons = await fetchMyTrustedPersons(trpcClient)
      selected = persons
      savedIds = persons.map((p) => p.id)
    } catch (error) {
      console.error('Failed to load trusted persons', error)
    } finally {
      loading = false
    }
  })

  function onQueryInput() {
    clearTimeout(searchTimer)
    const term = query.trim()
    dropdownOpen = true
    highlighted = 0
    if (!term) {
      results = []
      searching = false
      return
    }
    searching = true
    searchTimer = setTimeout(async () => {
      const seq = ++searchSeq
      try {
        const items = await searchPublishers(trpcClient, term)
        if (seq === searchSeq) results = items
      } catch (error) {
        console.error('Failed to search publishers', error)
        if (seq === searchSeq) results = []
      } finally {
        if (seq === searchSeq) searching = false
      }
    }, 300)
  }

  function add(person: TPerson) {
    selected = [...selected, person]
    query = ''
    results = []
    dropdownOpen = false
  }

  function remove(id: string) {
    selected = selected.filter((p) => p.id !== id)
  }

  function onKeydown(event: KeyboardEvent) {
    if (!dropdownOpen || !visibleResults.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      highlighted = (highlighted + 1) % visibleResults.length
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      highlighted = (highlighted - 1 + visibleResults.length) % visibleResults.length
    } else if (event.key === 'Enter') {
      event.preventDefault()
      add(visibleResults[highlighted])
    } else if (event.key === 'Escape') {
      dropdownOpen = false
    }
  }

  async function handleSave() {
    if (!hasChanges || saving) return
    saving = true
    try {
      await saveTrustedPersons(trpcClient, publisherStore.title, selectedIds)
      savedIds = [...selectedIds]
      notify('Trusted persons saved', ToastType.SUCCESS)
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : 'Failed to save trusted persons'
      notify(message, ToastType.FAIL)
    } finally {
      saving = false
    }
  }
</script>

<ProfileCard
  title="Trusted persons"
  description="People you trust can create and mint content on your behalf. The minted tokens are transferred to your wallet."
>
  {#if !hasPublisher}
    <p class="text-sm text-[#9d99a0]">Save your profile first to manage trusted persons.</p>
  {:else}
    <div class="relative">
      <label for="trusted-person-search" class="sr-only">Find a publisher</label>
      <input
        id="trusted-person-search"
        type="text"
        autocomplete="off"
        placeholder="Search publishers by name…"
        bind:value={query}
        oninput={onQueryInput}
        onkeydown={onKeydown}
        onfocus={() => (dropdownOpen = query.trim().length > 0)}
        onblur={() => setTimeout(() => (dropdownOpen = false), 150)}
        disabled={loading || saving}
        class="h-12 w-full rounded-sm border border-[#ded9d5] bg-white px-4 text-[15px] text-dark outline-none transition-colors placeholder:text-[#c0bcc2] focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-70"
      />

      {#if dropdownOpen && query.trim()}
        <ul
          class="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-[#ded9d5] bg-white py-1 shadow-lg"
          role="listbox"
        >
          {#if searching}
            <li class="flex items-center gap-2 px-4 py-3 text-sm text-[#9d99a0]">
              <span class="loading loading-spinner loading-xs"></span> Searching…
            </li>
          {:else if !visibleResults.length}
            <li class="px-4 py-3 text-sm text-[#9d99a0]">No publishers found</li>
          {:else}
            {#each visibleResults as person, i (person.id)}
              <li role="option" aria-selected={i === highlighted}>
                <button
                  type="button"
                  class="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-dark hover:bg-[#f8f5f1] {i ===
                  highlighted
                    ? 'bg-[#f8f5f1]'
                    : ''}"
                  onmousedown={(e) => e.preventDefault()}
                  onclick={() => add(person)}
                >
                  <PublisherAvatar title={person.title} avatarUrl={person.avatarUrl} />
                  <span class="truncate">{person.title || 'Untitled publisher'}</span>
                </button>
              </li>
            {/each}
          {/if}
        </ul>
      {/if}
    </div>

    <div class="mt-4 min-h-10">
      {#if loading}
        <span class="loading loading-spinner loading-sm text-primary"></span>
      {:else if !selected.length}
        <p class="text-sm text-[#9d99a0]">You haven't added anyone yet.</p>
      {:else}
        <ul class="flex flex-wrap gap-2">
          {#each selected as person (person.id)}
            <li class="flex items-center gap-2 rounded-full border border-[#e3ddd8] bg-[#f8f5f1] py-1 pl-1 pr-2">
              <PublisherAvatar title={person.title} avatarUrl={person.avatarUrl} />
              <span class="max-w-48 truncate text-sm font-medium text-dark">{person.title || 'Untitled publisher'}</span
              >
              <button
                type="button"
                class="flex size-5 items-center justify-center rounded-full text-[#9d99a0] transition-colors hover:bg-[#e8e2dc] hover:text-dark"
                aria-label={`Remove ${person.title}`}
                onclick={() => remove(person.id)}
                disabled={saving}
              >
                ×
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <div class="mt-5 flex justify-end">
      <button
        type="button"
        onclick={handleSave}
        disabled={!hasChanges || saving || loading}
        class="inline-flex h-10 min-w-28 items-center justify-center rounded-sm bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-[#5a28ef] disabled:cursor-not-allowed disabled:bg-[#dedad7] disabled:text-white/70"
      >
        {#if saving}
          <span class="loading loading-spinner loading-xs"></span>
        {:else}
          Save
        {/if}
      </button>
    </div>
  {/if}
</ProfileCard>
