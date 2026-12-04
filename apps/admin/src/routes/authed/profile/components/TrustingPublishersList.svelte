<script lang="ts">
  import PublisherAvatar from '$lib/components/PublisherAvatar.svelte'
  import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'
  import ProfileCard from './ProfileCard.svelte'
</script>

{#if trustingPublishersStore.items.length}
  <ProfileCard
    title="You can publish for"
    description="These publishers trust you. When creating content, choose one of them in “Publish as”."
  >
    <ul class="divide-y divide-[#f0ebe6]">
      {#each trustingPublishersStore.items as publisher (publisher.id)}
        <li class="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          <PublisherAvatar title={publisher.title} avatarUrl={publisher.avatarUrl} size="md" />
          <span class="truncate text-sm font-medium text-dark">{publisher.title || 'Untitled publisher'}</span>
        </li>
      {/each}
    </ul>
  </ProfileCard>
{/if}
