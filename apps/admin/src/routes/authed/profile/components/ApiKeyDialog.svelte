<script lang="ts">
  import { tick } from 'svelte'
  import type { ModalProps } from 'svelte-modals'
  import { ModalBase, notify, ToastType } from '@repo/ui-components'

  import ChevronDownIcon from '$lib/components/icons/ChevronDownIcon.svelte'
  import { API_KEY_TTL_OPTIONS, MAX_API_KEY_DAYS, MAX_API_KEY_NAME_LENGTH } from '$lib/constants/api-key'
  import { isValidApiKeyDays, isValidApiKeyName, resolveTtlSeconds } from '$lib/helpers/api-key'
  import type { ApiKeyTtl, ApiKeyTtlPreset } from '$lib/types/api-key'
  import { formatDate } from '../../files/helper'
  import type { ApiKeyDialogProps } from '../types'

  type Props = ModalProps & ApiKeyDialogProps

  let { isOpen, close, mode, initialName, onConfirm }: Props = $props()

  // The dialog is instantiated fresh on every open, so reading the prop once is intended.
  // svelte-ignore state_referenced_locally
  let name = $state(initialName)
  let ttl = $state<ApiKeyTtl | ''>('')
  let lastPreset = $state<ApiKeyTtlPreset | null>(null)
  let customDaysInput = $state('')
  let customInput: HTMLInputElement | null = $state(null)
  let selectInput: HTMLSelectElement | null = $state(null)
  let submitting = $state(false)
  let error = $state<string | null>(null)
  let nameTouched = $state(false)

  const customDays = $derived(Number(customDaysInput.trim()))
  const customValid = $derived(/^\d+$/.test(customDaysInput.trim()) && isValidApiKeyDays(customDays))
  const nameValid = $derived(isValidApiKeyName(name))
  const showNameError = $derived(nameTouched && !nameValid)
  const ttlReady = $derived(ttl !== '' && (ttl !== 'custom' || customValid))
  const canSubmit = $derived(nameValid && ttlReady && !submitting)

  const previewSeconds = $derived.by(() => {
    if (ttl === '') return null
    if (ttl === 'custom' && !customValid) return null
    return resolveTtlSeconds(ttl, customDays)
  })

  const previewLabel = $derived.by(() => {
    if (ttl === '') return ''
    if (ttl === 'never') return 'This key will not expire.'
    if (ttl === 'custom' && !customValid) return `Enter a whole number from 1 to ${MAX_API_KEY_DAYS} days.`
    if (previewSeconds === null) return ''
    return `Expires on ${formatDate(new Date(Date.now() + previewSeconds * 1000))}`
  })

  const title = $derived(mode === 'create' ? 'Create API key' : 'Regenerate API key')

  async function handleTtlChange(event: Event) {
    const next = (event.currentTarget as HTMLSelectElement).value as ApiKeyTtl | ''
    if (next === '') return

    ttl = next
    error = null

    if (next !== 'custom') {
      lastPreset = next
      return
    }

    customDaysInput = ''
    await tick()
    customInput?.focus()
  }

  async function usePreset() {
    if (lastPreset === null) return
    ttl = lastPreset
    customDaysInput = ''
    error = null
    await tick()
    selectInput?.focus()
  }

  function errorMessage(value: unknown, fallback: string) {
    return value instanceof Error && value.message ? value.message : fallback
  }

  async function handleConfirm() {
    if (ttl === '' || !canSubmit) return

    submitting = true
    error = null

    try {
      const seconds = resolveTtlSeconds(ttl, customDays)
      await onConfirm(name.trim(), seconds)
      close()
    } catch (submitError) {
      error = errorMessage(submitError, 'Failed to create API key')
      notify(error, ToastType.FAIL)
    } finally {
      submitting = false
    }
  }

  function handleClose() {
    if (submitting) return
    close()
  }
</script>

{#if isOpen}
  <ModalBase onClose={handleClose} isBack={false} maxWidth="max-w-xl">
    <div class="flex flex-col">
      <div class="space-y-2">
        <h3 class="text-left text-[22px] font-semibold text-dark">{title}</h3>
        <p class="text-base leading-6 text-[#747474]">
          {#if mode === 'regenerate'}
            All active API keys will stop working immediately. Any integrations using them must be updated.
          {:else}
            Choose how long the key should stay valid. It will be shown only once after creation.
          {/if}
        </p>
      </div>

      <div class="mt-4 flex flex-col gap-1">
        <label for="api-key-name" class="text-sm text-[#71707a]">Name</label>
        <input
          id="api-key-name"
          type="text"
          bind:value={name}
          maxlength={MAX_API_KEY_NAME_LENGTH}
          autocomplete="off"
          disabled={submitting}
          onblur={() => (nameTouched = true)}
          aria-invalid={showNameError}
          aria-describedby={showNameError ? 'api-key-name-error' : undefined}
          class="h-11 w-full rounded border border-[#ddd] bg-white px-3 text-sm text-[#202025] outline-none transition-colors placeholder:text-[#c0bcc2] focus:border-primary disabled:cursor-not-allowed disabled:opacity-70"
        />
        {#if showNameError}
          <p id="api-key-name-error" class="text-xs text-[#f80000]">
            Enter a key name (1–{MAX_API_KEY_NAME_LENGTH} characters).
          </p>
        {/if}
      </div>

      <div class="mt-4 flex flex-col gap-1">
        {#if ttl === 'custom'}
          <label for="api-key-custom-days" class="text-sm text-[#71707a]">Expiration (days)</label>
          <div class="flex items-center gap-3">
            <input
              bind:this={customInput}
              bind:value={customDaysInput}
              id="api-key-custom-days"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="days"
              disabled={submitting}
              aria-invalid={customDaysInput.trim() !== '' && !customValid}
              aria-describedby="api-key-expiry-preview"
              class="h-11 w-full rounded border border-[#ddd] bg-white px-3 text-sm text-[#202025] outline-none transition-colors focus:border-primary disabled:cursor-not-allowed disabled:opacity-70"
            />
            <button
              type="button"
              class="shrink-0 text-sm font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              onclick={() => void usePreset()}
              disabled={submitting || lastPreset === null}
            >
              Use preset
            </button>
          </div>
        {:else}
          <label for="api-key-ttl" class="text-sm text-[#71707a]">Expiration</label>
          <div class="relative">
            <select
              bind:this={selectInput}
              value={ttl}
              id="api-key-ttl"
              onchange={handleTtlChange}
              disabled={submitting}
              class="h-11 w-full appearance-none rounded border border-[#ddd] bg-white px-3 pr-10 text-sm text-[#202025] outline-none transition-colors focus:border-primary disabled:cursor-not-allowed disabled:opacity-70"
            >
              <option value="" disabled>Select expiration</option>
              {#each API_KEY_TTL_OPTIONS as option (option.value)}
                <option value={option.value}>{option.label}</option>
              {/each}
              <option value="custom">Custom…</option>
            </select>
            <ChevronDownIcon color="#71707a" class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
        {/if}

        <p id="api-key-expiry-preview" class="mt-1 text-xs text-[#71707a]">{previewLabel}</p>
      </div>

      {#if error}
        <p class="mt-3 text-sm text-[#f80000]" role="alert">{error}</p>
      {/if}

      <div class="mt-7.5 flex justify-end gap-4">
        <button
          type="button"
          class="rounded border border-[#ddd] bg-cream px-8 py-2.5 text-sm font-medium text-dark disabled:cursor-not-allowed disabled:opacity-50"
          onclick={handleClose}
          disabled={submitting}
        >
          Cancel
        </button>
        <button
          type="button"
          class="rounded bg-primary px-8 py-2.5 text-sm font-medium text-cream disabled:cursor-not-allowed disabled:bg-[#e1dddb]"
          onclick={() => void handleConfirm()}
          disabled={!canSubmit}
        >
          {#if submitting}
            <span class="loading loading-spinner loading-xs"></span>
          {:else}
            {mode === 'create' ? 'Create' : 'Regenerate'}
          {/if}
        </button>
      </div>
    </div>
  </ModalBase>
{/if}
