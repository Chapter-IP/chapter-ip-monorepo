<script lang="ts">
  import { publisherStore } from '$lib/stores/publisher.svelte'
  import { trustingPublishersStore } from '$lib/stores/trusting-publishers.svelte'
  import EditPublisher from './components/EditPublisher.svelte'
  import ProfileCard from './components/ProfileCard.svelte'
  import CashoutForm from './components/CashoutForm.svelte'
  import CashoutRequestsList from './components/CashoutRequestsList.svelte'
  import TrustedPersonsSection from './components/TrustedPersonsSection.svelte'
  import TrustingPublishersList from './components/TrustingPublishersList.svelte'
  import SubscriptionPriceInput from '$lib/components/SubscriptionPriceInput.svelte'
  import CopyIcon from '$lib/components/icons/CopyIcon.svelte'
  import { useProfileSave } from '$lib/hooks/useProfileSave.svelte'
  import { useClipboard } from '$lib/hooks/useClipboard.svelte'
  import { useCashout } from './hooks/useCashout.svelte'
  import { TABLE_PAGE_SIZE } from '$lib/constants'
  import { authStore } from '$lib'
  import { onMount } from 'svelte'

  import type { TRPCClient, AppRouter } from '@repo/trpc/client'

  let { data }: { data: { trpcClient: TRPCClient<AppRouter> } } = $props()
  let avatarUrl = $derived(publisherStore.avatarUrl || '')
  let displayName = $state(publisherStore.title || '')
  let imageInput: HTMLInputElement | null = $state(null)
  let email = $state('')
  let emailLoading = $state(true)

  const profileSave = useProfileSave(data.trpcClient)
  const cashout = useCashout()
  const { copyToClipboard } = useClipboard()

  const shortAddress = $derived(
    publisherStore.evmAddress ? `${publisherStore.evmAddress.slice(0, 6)}…${publisherStore.evmAddress.slice(-4)}` : '',
  )

  onMount(async () => {
    try {
      const user = await authStore.getCurrentUser()
      email = typeof user.email === 'string' ? user.email : ''
    } catch (error) {
      console.error('Failed to load current user:', error)
    } finally {
      emailLoading = false
    }
  })

  function handlePublisherUpdate(name: string, avatar: string) {
    displayName = name
    profileSave.updatePublisherData(name, avatar)
  }

  function handleImageInput(event: Event) {
    const target = event.target as HTMLInputElement
    const file = target?.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      alert('Please select an image file')
      target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Please select an image smaller than 5 MB')
      target.value = ''
      return
    }

    publisherStore.setAvatarFile(file)
    profileSave.updatePublisherData(displayName, publisherStore.avatarUrl)
    target.value = ''
  }
</script>

<section class="min-h-xl w-full rounded-3xl bg-[#f8f5f1] px-4 py-8 sm:px-8 sm:py-10 lg:px-10">
  <header class="mb-8">
    <h1 class="text-[22px] font-semibold text-dark">Profile</h1>
    <p class="mt-1 text-sm text-[#69656d]">Manage your public profile, earnings and who can publish on your behalf.</p>
  </header>

  <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
    <!-- Account -->
    <aside class="lg:sticky lg:top-6">
      <ProfileCard>
        <div class="flex flex-col items-center text-center">
          <button
            type="button"
            onclick={() => imageInput?.click()}
            class="group relative block rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
            aria-label="Choose a profile image"
          >
            <div
              class="flex size-28 items-center justify-center overflow-hidden rounded-full border-2 border-[#d7d1cd] bg-primary text-white"
            >
              {#if !!avatarUrl}
                <img src={avatarUrl} alt="Profile preview" class="size-full object-cover" />
              {:else}
                <span class="font-heading text-[54px] font-semibold leading-none">
                  {displayName?.[0]?.toUpperCase() || 'U'}
                </span>
              {/if}
            </div>

            <span
              class="absolute -bottom-1 -right-1 flex size-10 items-center justify-center rounded-full border-4 border-white bg-[#eeeae6] text-[#aaa5ad] transition-colors group-hover:text-primary"
            >
              <svg viewBox="0 0 24 24" class="size-5" aria-hidden="true">
                <path
                  d="M12 6v12M6 12h12"
                  fill="none"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-width="1.5"
                />
              </svg>
            </span>
          </button>

          <p class="mt-4 max-w-full truncate text-lg font-semibold text-dark">{displayName || 'Your name'}</p>
          {#if publisherStore.evmAddress}
            <button
              type="button"
              class="mt-1 inline-flex items-center gap-1 rounded-full bg-[#f8f5f1] px-3 py-1 font-mono text-xs text-[#69656d] transition-colors hover:text-dark"
              title={publisherStore.evmAddress}
              onclick={() => copyToClipboard(publisherStore.evmAddress, 'Wallet address copied')}
            >
              {shortAddress}
              <CopyIcon class="size-4" />
            </button>
          {/if}
        </div>

        <div class="mt-6 flex flex-col gap-5 border-t border-[#f0ebe6] pt-6">
          <EditPublisher onUpdate={handlePublisherUpdate} />

          <div>
            <label for="profile-email" class="mb-2.5 block text-sm font-medium text-[#69656d]">Email address</label>
            <input
              id="profile-email"
              type="email"
              value={email}
              placeholder={emailLoading ? 'Loading email...' : 'Email unavailable'}
              class="h-13 w-full rounded-sm border border-[#ded9d5] bg-[#faf8f6] px-4 text-[15px] text-[#9d99a0] outline-none disabled:cursor-not-allowed disabled:opacity-100"
              disabled
            />
          </div>

          <p class="text-xs text-[#ef476f]">* required field</p>

          <button
            class="inline-flex h-10 w-full items-center justify-center rounded-sm bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-[#5a28ef] disabled:cursor-not-allowed disabled:bg-[#dedad7] disabled:text-white/70"
            onclick={profileSave.handleSaveAll}
            disabled={!profileSave.hasChanges || profileSave.loading}
          >
            {#if profileSave.loading}
              <span class="loading loading-spinner loading-xs"></span>
            {:else}
              Save profile
            {/if}
          </button>
        </div>
      </ProfileCard>
    </aside>

    <div class="flex min-w-0 flex-col gap-6">
      <!-- Earnings -->
      <div class="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ProfileCard title="Cash out" class="h-full">
          <CashoutForm
            loading={cashout.loading}
            submitting={cashout.submitting}
            available={cashout.available}
            pending={cashout.pending}
            formattedAvailable={cashout.formattedAvailable}
            formattedPending={cashout.formattedPending}
            canSubmit={cashout.canSubmit}
            usernameError={cashout.usernameError}
            bind:platform={cashout.platform}
            bind:username={cashout.username}
            onCashout={cashout.handleCashout}
          />
        </ProfileCard>

        <ProfileCard title="Subscription price" description="Monthly price for your membership." class="h-full">
          <SubscriptionPriceInput />
        </ProfileCard>
      </div>

      <!-- Collaboration -->
      <div
        class="grid grid-cols-1 gap-6 {trustingPublishersStore.items.length
          ? 'xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'
          : ''}"
      >
        <TrustedPersonsSection trpcClient={data.trpcClient} />
        <TrustingPublishersList />
      </div>

      <!-- Cash out history -->
      <ProfileCard title="Cash out requests">
        <CashoutRequestsList
          items={cashout.pagination.items}
          loading={cashout.pagination.loading}
          cancellingId={cashout.cancellingId}
          from={cashout.pagination.items.length ? cashout.pagination.currentPage * TABLE_PAGE_SIZE + 1 : 0}
          to={cashout.pagination.currentPage * TABLE_PAGE_SIZE + cashout.pagination.items.length}
          total={cashout.pagination.totalCount}
          previousDisabled={cashout.pagination.currentPage === 0 || cashout.pagination.loading}
          nextDisabled={!cashout.pagination.hasNext || cashout.pagination.loading}
          onCancel={cashout.handleCancel}
          onPrevious={cashout.pagination.prevPage}
          onNext={cashout.pagination.nextPage}
        />
      </ProfileCard>
    </div>
  </div>
</section>

<input
  type="file"
  class="hidden"
  bind:this={imageInput}
  onchange={handleImageInput}
  accept="image/png,image/jpeg,image/webp"
/>
