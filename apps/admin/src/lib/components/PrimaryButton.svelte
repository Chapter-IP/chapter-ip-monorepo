<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    type?: 'button' | 'submit'
    loading?: boolean
    disabled?: boolean
    class?: string
    onclick?: () => void
    children: Snippet
  }

  let { type = 'button', loading = false, disabled = false, class: className = '', onclick, children }: Props = $props()
</script>

<button
  {type}
  {onclick}
  disabled={disabled || loading}
  class="inline-flex h-10 min-w-28 items-center justify-center rounded-sm bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-[#5a28ef] disabled:cursor-not-allowed disabled:bg-[#dedad7] disabled:text-white/70 {className}"
>
  {#if loading}
    <span class="loading loading-spinner loading-xs"></span>
  {:else}
    {@render children()}
  {/if}
</button>
