<script lang="ts">
  import { notify, ToastType } from '@repo/ui-components'
  import PrimaryButton from '$lib/components/PrimaryButton.svelte'
  import PublisherAvatar from '$lib/components/PublisherAvatar.svelte'
  import { getErrorMessage } from '$lib/helpers/error'
  import { sendPublisherInvite } from '$lib/services/publisher-invite'
  import { getTrpcClient } from '$lib/stores/trpc-client'
  import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'
  import ProfileCard from './ProfileCard.svelte'

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  let email = $state('')
  let sending = $state(false)
  const canSend = $derived(EMAIL_PATTERN.test(email.trim()) && !sending)

  async function sendInvite(event: SubmitEvent) {
    event.preventDefault()
    if (!canSend) return

    sending = true
    try {
      const to = email.trim()
      await sendPublisherInvite(getTrpcClient(), to)
      notify(`Invite sent to ${to}`, ToastType.SUCCESS)
      email = ''
    } catch (error) {
      notify(getErrorMessage(error, 'Failed to send invite'), ToastType.FAIL)
    } finally {
      sending = false
    }
  }
</script>

<ProfileCard
  title="You can publish for"
  description="Publishers who let you publish on their behalf. Invite someone by email to ask for access."
>
  {#if trustingPublishersStore.items.length}
    <ul class="mb-5 divide-y divide-[#f0ebe6]">
      {#each trustingPublishersStore.items as publisher (publisher.id)}
        <li class="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          <PublisherAvatar title={publisher.title} avatarUrl={publisher.avatarUrl} size="md" />
          <span class="truncate text-sm font-medium text-dark">{publisher.title || 'Untitled publisher'}</span>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="mb-5 text-sm text-[#69656d]">Nobody has given you access yet.</p>
  {/if}

  <form class="flex flex-col gap-3 sm:flex-row" onsubmit={sendInvite}>
    <label for="invite-email" class="sr-only">Email to invite</label>
    <input
      id="invite-email"
      type="email"
      bind:value={email}
      placeholder="name@example.com"
      autocomplete="off"
      class="h-10 min-w-0 flex-1 rounded-sm border border-[#ded9d5] bg-white px-4 text-[15px] text-dark outline-none focus:border-primary"
    />
    <PrimaryButton type="submit" loading={sending} disabled={!canSend}>Send invite</PrimaryButton>
  </form>
  <p class="mt-2 text-xs text-[#69656d]">
    They get an email and must accept it before you can publish for them. An account is created for new emails.
  </p>
</ProfileCard>
