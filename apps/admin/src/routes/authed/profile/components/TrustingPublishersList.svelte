<script lang="ts">
  import { onMount } from 'svelte'
  import { notify, ToastType } from '@repo/ui-components'
  import PrimaryButton from '$lib/components/PrimaryButton.svelte'
  import PublisherAvatar from '$lib/components/PublisherAvatar.svelte'
  import { getErrorMessage } from '$lib/helpers/error'
  import {
    fetchSentPublisherInvites,
    resendPublisherInvite,
    sendPublisherInvite,
    type TSentPublisherInvite,
  } from '$lib/services/publisher-invite'
  import { getTrpcClient } from '$lib/stores/trpc-client'
  import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'
  import ProfileCard from './ProfileCard.svelte'

  type TInviteRow = TSentPublisherInvite & { resendAt: number }

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const MINUTE = 60_000

  let email = $state('')
  let sending = $state(false)
  const canSend = $derived(EMAIL_PATTERN.test(email.trim()) && !sending)

  let invites = $state<TInviteRow[]>([])
  let resendingId = $state<string | null>(null)
  let now = $state(Date.now())

  const publishers = $derived(trustingPublishersStore.items)
  const isEmpty = $derived(!publishers.length && !invites.length)

  onMount(() => {
    void loadInvites()
    const timer = setInterval(() => (now = Date.now()), 15_000)
    return () => clearInterval(timer)
  })

  async function loadInvites() {
    try {
      const items = await fetchSentPublisherInvites(getTrpcClient())
      const loadedAt = Date.now()
      now = loadedAt
      invites = items.map((invite) => ({ ...invite, resendAt: loadedAt + invite.resendInMs }))
    } catch (error) {
      console.error('Failed to load sent invites', error)
    }
  }

  function resendLabel(invite: TInviteRow) {
    const waitMs = invite.resendAt - now
    return waitMs > 0 ? `Resend in ${Math.ceil(waitMs / MINUTE)} min` : 'Resend'
  }

  async function sendInvite(event: SubmitEvent) {
    event.preventDefault()
    if (!canSend) return

    sending = true
    try {
      const to = email.trim()
      await sendPublisherInvite(getTrpcClient(), to)
      notify(`Invite sent to ${to}`, ToastType.SUCCESS)
      email = ''
      await loadInvites()
    } catch (error) {
      notify(getErrorMessage(error, 'Failed to send invite'), ToastType.FAIL)
    } finally {
      sending = false
    }
  }

  async function resend(invite: TInviteRow) {
    if (resendingId || invite.resendAt > now) return

    resendingId = invite.id
    try {
      await resendPublisherInvite(getTrpcClient(), invite.id)
      notify(`Invite resent to ${invite.email}`, ToastType.SUCCESS)
    } catch (error) {
      notify(getErrorMessage(error, 'Failed to resend invite'), ToastType.FAIL)
    } finally {
      await loadInvites()
      resendingId = null
    }
  }
</script>

<ProfileCard
  title="You can publish for"
  description="Publishers who let you publish on their behalf. Invite someone by email to ask for access."
>
  {#if isEmpty}
    <p class="mb-5 text-sm text-[#69656d]">Nobody has given you access yet.</p>
  {:else}
    <div class="mb-5 max-h-44 overflow-y-auto pr-1">
      <ul class="flex flex-wrap gap-2">
        {#each publishers as publisher (publisher.id)}
          <li
            class="flex max-w-full items-center gap-2 rounded-full border border-[#e3ddd8] bg-[#f8f5f1] py-1 pl-1 pr-3"
            title={publisher.title || 'Untitled publisher'}
          >
            <PublisherAvatar title={publisher.title} avatarUrl={publisher.avatarUrl} />
            <span class="max-w-48 truncate text-sm font-medium text-dark">
              {publisher.title || 'Untitled publisher'}
            </span>
          </li>
        {/each}

        {#each invites as invite (invite.id)}
          {@const coolingDown = invite.resendAt > now}
          <li
            class="flex max-w-full items-center gap-2 rounded-full border border-dashed border-[#d6cfc8] bg-white py-1 pl-1 pr-1.5"
          >
            <span
              class="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#efe9e3] text-xs font-semibold text-[#9d99a0]"
              aria-hidden="true"
            >
              {invite.email[0]?.toUpperCase() ?? '?'}
            </span>
            <span class="max-w-48 truncate text-sm text-[#69656d]" title={invite.email}>{invite.email}</span>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium {invite.expired
                ? 'bg-[#fbeaea] text-[#b3261e]'
                : 'bg-[#f3eee9] text-[#8a8590]'}"
            >
              {invite.expired ? 'Expired' : 'Pending'}
            </span>
            <button
              type="button"
              class="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium transition-colors {coolingDown
                ? 'cursor-default text-[#b5b1b8]'
                : 'text-primary hover:bg-[#f8f5f1]'}"
              disabled={coolingDown || resendingId !== null}
              aria-label={`${resendLabel(invite)} invite to ${invite.email}`}
              onclick={() => resend(invite)}
            >
              {#if resendingId === invite.id}
                <span class="loading loading-spinner loading-xs"></span>
              {:else}
                {resendLabel(invite)}
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    </div>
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
    They get an email and must accept it before you can publish for them. An account is created for new emails. You can
    resend an invite once every 15 minutes.
  </p>
</ProfileCard>
