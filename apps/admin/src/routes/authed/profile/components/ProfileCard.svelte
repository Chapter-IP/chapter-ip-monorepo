<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    title?: string
    description?: string
    class?: string
    actions?: Snippet
    children: Snippet
  }

  let { title, description, class: className = '', actions, children }: Props = $props()
</script>

<section
  class="rounded-2xl border border-[#ebe5df] bg-white p-5 shadow-[0_1px_2px_rgba(26,26,46,0.04)] sm:p-6 {className}"
>
  {#if title || actions}
    <header class="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        {#if title}
          <h2 class="text-lg font-semibold text-dark">{title}</h2>
        {/if}
        {#if description}
          <p class="mt-1 text-sm text-[#69656d]">{description}</p>
        {/if}
      </div>
      {#if actions}
        <div class="shrink-0">{@render actions()}</div>
      {/if}
    </header>
  {/if}

  {@render children()}
</section>
