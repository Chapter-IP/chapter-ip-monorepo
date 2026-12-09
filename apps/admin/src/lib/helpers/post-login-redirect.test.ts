import { beforeEach, describe, expect, it, vi } from 'vitest'
import { rememberPostLoginPath, takePostLoginPath } from './post-login-redirect'

const storage = new Map<string, string>()

beforeEach(() => {
  storage.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
})

describe('post-login redirect', () => {
  it('returns the remembered page once', () => {
    rememberPostLoginPath('/authed/invites/abc')

    const first = takePostLoginPath('/authed/files')
    const second = takePostLoginPath('/authed/files')

    expect(first).toBe('/authed/invites/abc')
    expect(second).toBe('/authed/files')
  })

  it('ignores paths outside the authed area', () => {
    rememberPostLoginPath('/privacy-terms')

    const path = takePostLoginPath('/authed/files')

    expect(path).toBe('/authed/files')
  })

  it('ignores tampered values pointing elsewhere', () => {
    storage.set('post_login_path', 'https://evil.example/authed/')

    const path = takePostLoginPath('/authed/files')

    expect(path).toBe('/authed/files')
  })
})
