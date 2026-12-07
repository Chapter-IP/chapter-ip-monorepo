<script lang="ts">
  import { page } from '$app/state'

  const isAccessError = $derived(page.status === 403)
  const title = $derived(isAccessError ? 'No access' : page.status === 404 ? 'Not found' : 'Something went wrong')
</script>

<section
  class="flex min-h-xl w-full flex-col items-center justify-center rounded-3xl bg-[#f8f5f1] px-6 py-16 text-center"
>
  <p class="text-sm font-semibold text-primary">{page.status}</p>
  <h1 class="mt-2 text-[22px] font-semibold text-dark">{title}</h1>
  <p class="mt-2 max-w-md text-sm text-[#69656d]">
    {page.error?.message ?? 'Please try again later.'}
  </p>
  <a
    href="/authed/files"
    class="mt-6 inline-flex h-10 items-center justify-center rounded-sm bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-[#5a28ef]"
  >
    Back to listings
  </a>
</section>
