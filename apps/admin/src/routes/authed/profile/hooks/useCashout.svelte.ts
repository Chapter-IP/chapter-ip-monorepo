import { onMount } from 'svelte'
import { notify, ToastType } from '@repo/ui-components'
import { useCursorPagination } from '$lib/hooks/useCursorPagination.svelte'
import { TABLE_PAGE_SIZE } from '$lib/constants'
import { formatPrice } from '$lib/helpers/format'
import { getErrorMessage } from '$lib/helpers/error'
import {
  cancelCashout,
  getCashoutBalance,
  getMyCashouts,
  requestCashout,
  type CreateCashoutInput,
} from '$lib/services/cashout'

type CashoutItem = Awaited<ReturnType<typeof getMyCashouts>>['items'][number]
type CashoutPlatform = CreateCashoutInput['platform']

const USERNAME_PATTERN = /^@\S+$/
const USERNAME_MAX_LENGTH = 128

class CashoutState {
  available = $state(0)
  pending = $state(0)
  loading = $state(true)
  submitting = $state(false)
  platform = $state<CashoutPlatform | ''>('')
  username = $state('')
  cancellingId = $state<string | null>(null)

  readonly formattedAvailable = $derived(formatPrice(this.available))
  readonly formattedPending = $derived(formatPrice(this.pending))
  private readonly trimmedUsername = $derived(this.username.trim())
  private readonly usernameValid = $derived(USERNAME_PATTERN.test(this.trimmedUsername))
  readonly usernameError = $derived(this.trimmedUsername !== '' && !this.usernameValid)
  readonly canSubmit = $derived(
    this.available > 0 &&
      !this.submitting &&
      !this.loading &&
      this.platform !== '' &&
      this.usernameValid &&
      this.trimmedUsername.length <= USERNAME_MAX_LENGTH,
  )

  readonly pagination = useCursorPagination<CashoutItem>({
    fetchPage: (cursor) =>
      getMyCashouts({
        limit: String(TABLE_PAGE_SIZE),
        sort: 'createdAt',
        order: 'desc',
        ...(cursor ? { cursor } : {}),
      }),
    onError: (err) => {
      console.error('Failed to load cash out requests', err)
      notify('Failed to load cash out requests', ToastType.FAIL)
    },
  })

  constructor() {
    onMount(async () => {
      try {
        await this.loadBalance()
      } catch {
        notify('Failed to load cash out balance', ToastType.FAIL)
      } finally {
        this.loading = false
      }
    })
  }

  handleCashout = async () => {
    if (!this.canSubmit || this.platform === '') return

    this.submitting = true
    try {
      await requestCashout({ amount: this.available, platform: this.platform, username: this.trimmedUsername })
      notify('Cash out requested successfully', ToastType.SUCCESS)
      this.platform = ''
      this.username = ''
      await this.refresh()
    } catch (error) {
      notify(getErrorMessage(error, 'Failed to request cash out'), ToastType.FAIL)
    } finally {
      this.submitting = false
    }
  }

  handleCancel = async (id: string) => {
    if (this.cancellingId) return

    this.cancellingId = id
    try {
      await cancelCashout(id)
      notify('Cash out cancelled', ToastType.SUCCESS)
      await this.refresh()
    } catch (error) {
      notify(getErrorMessage(error, 'Failed to cancel cash out'), ToastType.FAIL)
    } finally {
      this.cancellingId = null
    }
  }

  private async loadBalance() {
    const balance = await getCashoutBalance()
    this.available = balance.available
    this.pending = balance.pending
  }

  private async refresh() {
    try {
      await this.loadBalance()
      await this.pagination.reload()
    } catch {
      notify('Failed to refresh cash out data', ToastType.FAIL)
    }
  }
}

export function useCashout() {
  return new CashoutState()
}
