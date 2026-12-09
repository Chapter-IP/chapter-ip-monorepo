import { API_KEY_TTL_OPTIONS, DAY_SECONDS, MAX_API_KEY_DAYS, MAX_API_KEY_NAME_LENGTH } from '$lib/constants/api-key'
import type { ApiKeyLike, ApiKeyTtl, ApiKeyTtlPreset } from '$lib/types/api-key'

export function ttlToSeconds(ttl: ApiKeyTtlPreset): number | null {
  const option = API_KEY_TTL_OPTIONS.find((option) => option.value === ttl)
  if (!option) {
    throw new Error(`Unknown API key TTL preset: ${ttl}`)
  }

  return option.seconds
}

export function daysToSeconds(days: number): number {
  return days * DAY_SECONDS
}

export function isValidApiKeyDays(days: number): boolean {
  return Number.isInteger(days) && days > 0 && days <= MAX_API_KEY_DAYS
}

export function isValidApiKeyName(name: string): boolean {
  const trimmed = name.trim()
  return trimmed.length > 0 && trimmed.length <= MAX_API_KEY_NAME_LENGTH
}

export function resolveTtlSeconds(ttl: ApiKeyTtl, customDays: number): number | null {
  if (ttl === 'custom') {
    if (!isValidApiKeyDays(customDays)) {
      throw new Error(`Invalid API key duration: ${customDays} days`)
    }
    return daysToSeconds(customDays)
  }
  return ttlToSeconds(ttl)
}

export function isApiKeyActive(key: ApiKeyLike, now = Date.now()): boolean {
  if (key.revokedAt) return false
  if (!key.expiresAt) return true

  const expiresAt = new Date(key.expiresAt).getTime()
  return Number.isFinite(expiresAt) ? expiresAt > now : false
}

export function pickActiveApiKey<T extends ApiKeyLike>(keys: readonly T[], now = Date.now()): T | null {
  let latest: T | null = null
  let latestCreatedAt = -Infinity

  for (const key of keys) {
    if (!isApiKeyActive(key, now)) continue

    const createdAt = new Date(key.createdAt).getTime()
    if (Number.isFinite(createdAt) && createdAt > latestCreatedAt) {
      latest = key
      latestCreatedAt = createdAt
    }
  }

  return latest
}

export async function replaceApiKey<T extends { id: string }>({
  issue,
  revoke,
  activeIds,
}: {
  issue: () => Promise<T>
  revoke: (id: string) => Promise<unknown>
  activeIds: readonly string[]
}): Promise<T> {
  const created = await issue()
  const previousIds = activeIds.filter((id) => id !== created.id)
  const results = await Promise.allSettled(previousIds.map((id) => revoke(id)))
  const revokeFailed = results.some((result) => result.status === 'rejected')

  if (revokeFailed) {
    await revoke(created.id).catch(() => undefined)
    throw new Error('Failed to revoke the previous API key')
  }

  return created
}
