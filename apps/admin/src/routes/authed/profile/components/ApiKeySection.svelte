<script lang="ts">
  import { onMount } from 'svelte'
  import { modals, type ModalProps } from 'svelte-modals'
  import { notify, ToastType } from '@repo/ui-components'

  import CopyIcon from '$lib/components/icons/CopyIcon.svelte'
  import { isApiKeyActive, pickActiveApiKey } from '$lib/helpers/api-key'
  import { useClipboard } from '$lib/hooks/useClipboard.svelte'
  import { issueApiKey, listApiKeys, regenerateApiKey } from '$lib/services/api-key'
  import type { ApiKeyMetadata } from '$lib/types/api-key'
  import { publisherStore } from '$lib/stores/publisher.svelte'
  import { formatDate } from '../../files/helper'
  import type { ApiKeyDialogProps } from '../types'
  import ApiKeyDialog from './ApiKeyDialog.svelte'

  const { copyToClipboard } = useClipboard()

  let loading = $state(true)
  let error = $state<string | null>(null)
  let keys = $state<ApiKeyMetadata[]>([])
  let revealedKey = $state<string | null>(null)

  const hasPublisher = $derived(Boolean(publisherStore.id))
  const activeKey = $derived(pickActiveApiKey(keys))
  const activeIds = $derived(keys.filter((key) => isApiKeyActive(key)).map((key) => key.id))

  function errorMessage(value: unknown, fallback: string) {
    return value instanceof Error && value.message ? value.message : fallback
  }

  async function loadKeys() {
    loading = true
    error = null

    try {
      const { items } = await listApiKeys()
      keys = items
    } catch (loadError) {
      error = errorMessage(loadError, 'Failed to load API key')
      notify(error, ToastType.FAIL)
    } finally {
      loading = false
    }
  }

  async function create(name: string, ttlSeconds: number | null) {
    const issued = await issueApiKey(name, ttlSeconds)
    const { apiKey, ...metadata } = issued

    keys = [metadata, ...keys]
    revealedKey = apiKey

    return issued
  }

  async function regenerate(name: string, ttlSeconds: number | null) {
    const previousIds = activeIds

    try {
      const issued = await regenerateApiKey(name, previousIds, ttlSeconds)
      const { apiKey, ...metadata } = issued

      keys = [...keys.filter((key) => !previousIds.includes(key.id)), metadata]
      revealedKey = apiKey
      return issued
    } catch (regenerateError) {
      await loadKeys()
      throw regenerateError
    }
  }

  function openDialog(mode: 'create' | 'regenerate') {
    if (!hasPublisher) return

    modals.open<ModalProps & ApiKeyDialogProps>(ApiKeyDialog, {
      mode,
      initialName: activeKey?.name ?? '',
      onConfirm: (name: string, ttlSeconds: number | null) =>
        mode === 'create' ? create(name, ttlSeconds) : regenerate(name, ttlSeconds),
    })
  }

  function copyRevealedKey() {
    if (!revealedKey) return
    void copyToClipboard(revealedKey, 'API key copied')
  }

  onMount(() => {
    if (!publisherStore.id) {
      loading = false
      return
    }

    void loadKeys()
  })
</script>

<div class="flex w-full flex-col">
  <h2 class="text-[22px] font-semibold text-dark">API key</h2>
  <p class="mt-1 text-sm text-[#69656d]">
    Create a key to connect external tools and services to your ChapterIP publisher account.
  </p>

  {#if loading}
    <span class="loading loading-spinner loading-sm mt-6 text-primary"></span>
  {:else if !hasPublisher}
    <p class="mt-6 text-sm text-[#9d99a0]">Save your profile first to manage API keys.</p>
  {:else if error && !activeKey}
    <div class="mt-6">
      <p class="text-sm text-[#f80000]" role="alert">{error}</p>
      <button
        type="button"
        class="mt-3 cursor-pointer text-sm font-semibold text-primary hover:underline"
        onclick={() => void loadKeys()}
      >
        Try again
      </button>
    </div>
  {:else}
    {#if activeKey}
      <div class="mt-6 w-full max-w-md rounded-lg border border-[#ded9d5] bg-white p-5">
        <dl class="space-y-2 text-sm">
          <div class="flex justify-between gap-4">
            <dt class="text-[#69656d]">Name</dt>
            <dd class="font-medium text-dark">{activeKey.name}</dd>
          </div>
          <div class="flex justify-between gap-4">
            <dt class="text-[#69656d]">Created</dt>
            <dd class="font-medium text-dark">{formatDate(activeKey.createdAt)}</dd>
          </div>
          <div class="flex justify-between gap-4">
            <dt class="text-[#69656d]">Expires</dt>
            <dd class="font-medium text-dark">
              {activeKey.expiresAt ? formatDate(activeKey.expiresAt) : 'Never'}
            </dd>
          </div>
        </dl>
      </div>
    {:else}
      <p class="mt-6 text-sm text-[#9d99a0]">You don't have an active API key yet.</p>
    {/if}

    <div class="mt-6 flex justify-start">
      <button
        type="button"
        class="inline-flex h-10 min-w-28 items-center justify-center rounded-sm bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-[#5a28ef] disabled:cursor-not-allowed disabled:bg-[#dedad7] disabled:text-white/70"
        onclick={() => openDialog(activeKey ? 'regenerate' : 'create')}
      >
        {activeKey ? 'Regenerate API key' : 'Create API key'}
      </button>
    </div>

    {#if revealedKey}
      <div class="mt-6 w-full max-w-md rounded-lg border border-[#f0c9a8] bg-[#fff8f1] p-5">
        <p class="text-sm font-semibold text-dark">Your new API key</p>
        <p class="mt-1 text-sm text-[#69656d]">Copy it now. For security reasons it won't be shown again.</p>

        <div class="mt-3 flex items-center gap-2">
          <code class="min-w-0 flex-1 truncate rounded-sm border border-[#ded9d5] bg-white px-3 py-2 text-sm">
            {revealedKey}
          </code>
          <button
            type="button"
            aria-label="Copy API key"
            class="inline-flex h-10 items-center gap-2 rounded-sm border border-[#ded9d5] bg-white px-3 transition-colors hover:border-primary"
            onclick={copyRevealedKey}
          >
            <CopyIcon class="size-4" />
          </button>
        </div>

        <button
          type="button"
          class="mt-4 cursor-pointer text-sm font-semibold text-primary hover:underline"
          onclick={() => (revealedKey = null)}
        >
          Dismiss
        </button>
      </div>
    {/if}
  {/if}
</div>
