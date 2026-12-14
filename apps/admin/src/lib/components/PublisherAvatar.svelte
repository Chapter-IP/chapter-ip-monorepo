<script lang="ts">
  interface Props {
    title?: string
    avatarUrl?: string
    size?: 'sm' | 'md'
  }

  let { title = '', avatarUrl = '', size = 'sm' }: Props = $props()
  const sizeClass = $derived(size === 'sm' ? 'size-7 text-xs' : 'size-10 text-sm')
</script>

<span
  class="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary font-semibold text-white {sizeClass}"
>
  {#if avatarUrl}
    <img src={avatarUrl} alt="" referrerpolicy="no-referrer" class="size-full object-cover" />
  {:else}
    {title?.[0]?.toUpperCase() || '?'}
  {/if}
</span>
