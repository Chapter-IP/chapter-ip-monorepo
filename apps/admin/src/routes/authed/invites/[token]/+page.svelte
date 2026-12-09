<script lang="ts">
  import { goto } from '$app/navigation'
  import { notify, ToastType } from '@repo/ui-components'
  import { authStore } from '$lib'
  import PrimaryButton from '$lib/components/PrimaryButton.svelte'
  import PublisherAvatar from '$lib/components/PublisherAvatar.svelte'
  import { getErrorMessage } from '$lib/helpers/error'
  import { rememberPostLoginPath } from '$lib/helpers/post-login-redirect'
  import { acceptPublisherInvite, declinePublisherInvite, type TPublisherInvite } from '$lib/services/publisher-invite'
  import { getTrpcClient } from '$lib/stores/trpc-client'

  let { data }: { data: { token: string; invite: TPublisherInvite } } = $props()

  let answering = $state<'accept' | 'decline' | null>(null)

  const invite = $derived(data.invite)
  const unavailableReason = $derived(
    invite.status !== 'pending'
      ? `This invite was already ${invite.status}.`
      : invite.expired
        ? 'This invite has expired. Ask the publisher to send a new one.'
        : !invite.isForCurrentUser
          ? `This invite was sent to ${invite.email}, but you are signed in with another account.`
          : null,
  )

  async function answer(action: 'accept' | 'decline') {
    answering = action
    try {
      if (action === 'accept') {
        await acceptPublisherInvite(getTrpcClient(), data.token)
        notify(`${invite.inviter.title} can now publish on your behalf`, ToastType.SUCCESS)
      } else {
        await declinePublisherInvite(getTrpcClient(), data.token)
        notify('Invite declined', ToastType.SUCCESS)
      }
      await goto('/authed/profile', { invalidateAll: true })
    } catch (error) {
      notify(getErrorMessage(error, 'Failed to answer the invite'), ToastType.FAIL)
    } finally {
      answering = null
    }
  }

  function switchAccount() {
    rememberPostLoginPath(`/authed/invites/${data.token}`)
    authStore.logout()
  }
</script>

<section
  class="flex min-h-xl w-full flex-col items-center justify-center rounded-3xl bg-[#f8f5f1] px-6 py-16 text-center"
>
  <div class="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
    <div class="flex justify-center">
      <PublisherAvatar title={invite.inviter.title} avatarUrl={invite.inviter.avatarUrl} size="md" />
    </div>
    <h1 class="mt-4 text-[20px] font-semibold text-dark">
      {invite.inviter.title} wants to publish on your behalf
    </h1>
    <p class="mt-2 text-sm text-[#69656d]">
      If you accept, {invite.inviter.title} can create and publish content for your account. The content and its earnings
      belong to you, and you can remove this access any time in your profile under Trusted persons.
    </p>

    {#if unavailableReason}
      <p class="mt-6 rounded-lg bg-[#f8f5f1] px-4 py-3 text-sm text-dark">{unavailableReason}</p>
      <div class="mt-6 flex flex-wrap justify-center gap-3">
        {#if invite.status === 'pending' && !invite.expired && !invite.isForCurrentUser}
          <PrimaryButton onclick={switchAccount}>Switch account</PrimaryButton>
        {/if}
        <a
          href="/authed/files"
          class="inline-flex h-10 items-center justify-center rounded-sm border border-[#ded9d5] px-6 text-sm font-semibold text-dark"
        >
          Go to listings
        </a>
      </div>
    {:else}
      <div class="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          class="inline-flex h-10 min-w-28 items-center justify-center rounded-sm border border-[#ded9d5] px-6 text-sm font-semibold text-dark disabled:opacity-60"
          disabled={answering !== null}
          onclick={() => answer('decline')}
        >
          {answering === 'decline' ? 'Declining…' : 'Decline'}
        </button>
        <PrimaryButton loading={answering === 'accept'} disabled={answering !== null} onclick={() => answer('accept')}>
          Accept
        </PrimaryButton>
      </div>
    {/if}
  </div>
</section>
