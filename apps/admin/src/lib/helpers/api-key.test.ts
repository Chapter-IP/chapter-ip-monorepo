import { describe, expect, it, vi } from 'vitest'

import { API_KEY_TTL_OPTIONS, MAX_API_KEY_DAYS, MAX_API_KEY_NAME_LENGTH } from '$lib/constants/api-key'
import {
  daysToSeconds,
  isApiKeyActive,
  isValidApiKeyDays,
  isValidApiKeyName,
  pickActiveApiKey,
  replaceApiKey,
  resolveTtlSeconds,
  ttlToSeconds,
} from './api-key'

import type { ApiKeyLike, ApiKeyTtl, ApiKeyTtlPreset } from '$lib/types/api-key'

const NOW = Date.parse('2026-01-01T00:00:00.000Z')

function makeKey(overrides: Partial<ApiKeyLike> = {}): ApiKeyLike {
  return {
    id: 'key-1',
    createdAt: '2025-12-01T00:00:00.000Z',
    expiresAt: null,
    revokedAt: null,
    ...overrides,
  }
}

describe('ttlToSeconds', () => {
  it.each([
    ['30d', 2_592_000],
    ['60d', 5_184_000],
    ['90d', 7_776_000],
    ['1y', 31_536_000],
    ['never', null],
  ] as const)('maps %s to the expected seconds', (ttl, expected) => {
    expect(ttlToSeconds(ttl)).toBe(expected)
  })

  it('exposes every preset as a select option', () => {
    expect(API_KEY_TTL_OPTIONS.map((option) => option.value)).toEqual(['30d', '60d', '90d', '1y', 'never'])
  })

  it('throws on an unknown preset instead of treating it as never-expiring', () => {
    expect(() => ttlToSeconds('bogus' as ApiKeyTtlPreset)).toThrow('Unknown API key TTL preset: bogus')
  })
})

describe('daysToSeconds', () => {
  it.each([
    [1, 86_400],
    [90, 7_776_000],
    [MAX_API_KEY_DAYS, 31_536_000],
  ] as const)('converts %s days to seconds', (days, expected) => {
    expect(daysToSeconds(days)).toBe(expected)
  })
})

describe('isValidApiKeyDays', () => {
  it.each([
    ['one day', 1, true],
    ['ninety days', 90, true],
    ['the maximum', MAX_API_KEY_DAYS, true],
    ['zero', 0, false],
    ['a negative value', -1, false],
    ['a fractional value', 1.5, false],
    ['NaN', Number.NaN, false],
    ['above the maximum', MAX_API_KEY_DAYS + 1, false],
  ] as const)('returns the expected result for %s', (_label, days, expected) => {
    expect(isValidApiKeyDays(days)).toBe(expected)
  })
})

describe('isValidApiKeyName', () => {
  it.each([
    ['a single character', 'a', true],
    ['a trimmed non-empty value', '  Production key  ', true],
    ['exactly the maximum length', 'k'.repeat(MAX_API_KEY_NAME_LENGTH), true],
    ['an empty string', '', false],
    ['only whitespace', '   ', false],
    ['above the maximum length', 'k'.repeat(MAX_API_KEY_NAME_LENGTH + 1), false],
  ] as const)('returns the expected result for %s', (_label, name, expected) => {
    expect(isValidApiKeyName(name)).toBe(expected)
  })
})

describe('resolveTtlSeconds', () => {
  it.each([
    ['30d', 2_592_000],
    ['60d', 5_184_000],
    ['90d', 7_776_000],
    ['1y', 31_536_000],
    ['never', null],
  ] as const)('resolves the %s preset', (ttl, expected) => {
    expect(resolveTtlSeconds(ttl, 45)).toBe(expected)
  })

  it('resolves a custom number of days', () => {
    expect(resolveTtlSeconds('custom', 45)).toBe(3_888_000)
  })

  it.each([0, -1, 1.5, Number.NaN, MAX_API_KEY_DAYS + 1] as const)(
    'rejects an invalid custom duration of %s days',
    (days) => {
      expect(() => resolveTtlSeconds('custom', days)).toThrow('Invalid API key duration')
    },
  )

  it('throws on an unknown preset instead of treating it as never-expiring', () => {
    expect(() => resolveTtlSeconds('bogus' as ApiKeyTtl, 45)).toThrow('Unknown API key TTL preset: bogus')
  })
})

describe('isApiKeyActive', () => {
  it.each([
    ['a key without expiry', makeKey(), true],
    ['a key expiring in the future', makeKey({ expiresAt: '2026-06-01T00:00:00.000Z' }), true],
    ['an expired key', makeKey({ expiresAt: '2025-06-01T00:00:00.000Z' }), false],
    ['a revoked key', makeKey({ revokedAt: '2025-12-15T00:00:00.000Z' }), false],
    ['a key with an invalid expiry', makeKey({ expiresAt: 'not-a-date' }), false],
  ] as const)('returns the expected result for %s', (_label, key, expected) => {
    expect(isApiKeyActive(key, NOW)).toBe(expected)
  })
})

describe('pickActiveApiKey', () => {
  it('returns null for an empty list', () => {
    expect(pickActiveApiKey([], NOW)).toBeNull()
  })

  it('returns null when every key is revoked or expired', () => {
    const keys = [
      makeKey({ id: 'revoked', revokedAt: '2025-12-15T00:00:00.000Z' }),
      makeKey({ id: 'expired', expiresAt: '2025-06-01T00:00:00.000Z' }),
    ]

    expect(pickActiveApiKey(keys, NOW)).toBeNull()
  })

  it('returns the newest active key', () => {
    const keys = [
      makeKey({ id: 'older', createdAt: '2025-10-01T00:00:00.000Z' }),
      makeKey({ id: 'newest', createdAt: '2025-12-15T00:00:00.000Z' }),
      makeKey({ id: 'middle', createdAt: '2025-11-01T00:00:00.000Z' }),
    ]

    expect(pickActiveApiKey(keys, NOW)?.id).toBe('newest')
  })

  it('selects the same key regardless of the input order', () => {
    const keys = [
      makeKey({ id: 'older', createdAt: '2025-10-01T00:00:00.000Z' }),
      makeKey({ id: 'newest', createdAt: '2025-12-15T00:00:00.000Z' }),
    ]

    expect(pickActiveApiKey([...keys].reverse(), NOW)?.id).toBe('newest')
  })

  it('skips active keys with an invalid creation date', () => {
    expect(pickActiveApiKey([makeKey({ createdAt: 'not-a-date' })], NOW)).toBeNull()
  })
})

describe('replaceApiKey', () => {
  it('issues a new key and revokes every previous active key', async () => {
    const issue = vi.fn(async () => ({ id: 'new-key' }))
    const revoke = vi.fn(async (_id: string) => undefined)

    const result = await replaceApiKey({
      issue,
      revoke,
      activeIds: ['old-key-1', 'old-key-2'],
    })

    expect(result).toEqual({ id: 'new-key' })
    expect(revoke).toHaveBeenCalledTimes(2)
    expect(revoke).toHaveBeenCalledWith('old-key-1')
    expect(revoke).toHaveBeenCalledWith('old-key-2')
  })

  it('does not revoke anything when there is no previous key', async () => {
    const issue = vi.fn(async () => ({ id: 'new-key' }))
    const revoke = vi.fn(async (_id: string) => undefined)

    const result = await replaceApiKey({ issue, revoke, activeIds: [] })

    expect(result).toEqual({ id: 'new-key' })
    expect(revoke).not.toHaveBeenCalled()
  })

  it('rolls back the new key when revoking a previous key fails', async () => {
    const issue = vi.fn(async () => ({ id: 'new-key' }))
    const revoke = vi.fn(async (id: string) => {
      if (id === 'old-key-1') throw new Error('revoke failed')
    })

    await expect(replaceApiKey({ issue, revoke, activeIds: ['old-key-1', 'old-key-2'] })).rejects.toThrow(
      'Failed to revoke the previous API key',
    )

    expect(revoke).toHaveBeenCalledWith('new-key')
  })

  it('still surfaces the failure when the rollback also fails', async () => {
    const issue = vi.fn(async () => ({ id: 'new-key' }))
    const revoke = vi.fn(async () => {
      throw new Error('revoke failed')
    })

    await expect(replaceApiKey({ issue, revoke, activeIds: ['old-key-1'] })).rejects.toThrow(
      'Failed to revoke the previous API key',
    )

    expect(revoke).toHaveBeenCalledWith('new-key')
  })

  it('never revokes the newly issued key as a previous key', async () => {
    const issue = vi.fn(async () => ({ id: 'new-key' }))
    const revoke = vi.fn(async (_id: string) => undefined)

    await replaceApiKey({ issue, revoke, activeIds: ['new-key', 'old-key-1'] })

    expect(revoke).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('old-key-1')
  })
})
