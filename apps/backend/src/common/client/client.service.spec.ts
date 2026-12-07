import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConfigService } from '@nestjs/config'

import { CommonClientService } from './client.service.js'

const config = {
  get: (key: string) => ({ 'credenza.clientId': 'client', 'credenza.clientSecret': 'secret' })[key],
  getOrThrow: () => 'https://accounts.test',
}
const service = new CommonClientService(config as unknown as ConfigService)
const fetchMock = vi.fn()

const respond = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('findOrCreateAccountByEmail', () => {
  it('returns an existing account without creating one', async () => {
    fetchMock.mockResolvedValueOnce(respond(200, { id: 'existing-sub' }))

    const sub = await service.findOrCreateAccountByEmail('a@example.com')

    expect(sub).toBe('existing-sub')
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0]![0]).toBe('https://accounts.test/accounts/info?email=a%40example.com')
  })

  it('creates an account when none exists', async () => {
    fetchMock.mockResolvedValueOnce(respond(404)).mockResolvedValueOnce(respond(201, { id: 'new-sub' }))

    const sub = await service.findOrCreateAccountByEmail('a@example.com')

    expect(sub).toBe('new-sub')
    expect(fetchMock.mock.calls[1]![0]).toBe('https://accounts.test/accounts')
    expect(fetchMock.mock.calls[1]![1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ email: 'a@example.com' }),
    })
  })

  it('looks the account up again when it was created concurrently', async () => {
    fetchMock
      .mockResolvedValueOnce(respond(404))
      .mockResolvedValueOnce(respond(409))
      .mockResolvedValueOnce(respond(200, { id: 'raced-sub' }))

    const sub = await service.findOrCreateAccountByEmail('a@example.com')

    expect(sub).toBe('raced-sub')
  })

  it('fails when Credenza rejects the creation', async () => {
    fetchMock.mockResolvedValueOnce(respond(404)).mockResolvedValueOnce(respond(403))

    const act = () => service.findOrCreateAccountByEmail('a@example.com')

    await expect(act()).rejects.toThrow('Cannot create account (403)')
  })
})
