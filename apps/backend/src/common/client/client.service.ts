import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { TClientInfo } from './client.types.js'

@Injectable()
export class CommonClientService {
  constructor(private readonly configService: ConfigService) {}
  getClientIdAndSecret(): { clientId: string; clientSecret: string } {
    const clientId = this.configService.get<string>('credenza.clientId')
    if (!clientId) {
      throw new Error('Missing CREDENZA_CLIENT_ID')
    }
    const clientSecret = this.configService.get<string>('credenza.clientSecret')
    if (!clientSecret) {
      throw new Error('Missing CREDENZA_CLIENT_SECRET')
    }
    return { clientId, clientSecret }
  }

  formatBasicToken() {
    const { clientId, clientSecret } = this.getClientIdAndSecret()
    const credentials = `${clientId}:${clientSecret}`
    const basicToken = Buffer.from(credentials).toString('base64')
    const authorizationHeader = `Basic ${basicToken}`
    return { authorizationHeader, basicToken }
  }

  async getActiveClient() {
    const accountsUrl = this.configService.getOrThrow<string>('credenza.accountsUrl')

    const response = await fetch(`${accountsUrl}/clients/current`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.formatBasicToken().authorizationHeader,
      },
    })
    if (!response.ok) {
      throw new Error('Cannot get active client')
    }
    const json = (await response.json()) as TClientInfo
    return json
  }

  async findAccountSubByEmail(email: string): Promise<string | null> {
    const accountsUrl = this.configService.getOrThrow<string>('credenza.accountsUrl')
    const response = await fetch(`${accountsUrl}/accounts/info?${new URLSearchParams({ email })}`, {
      headers: { Authorization: this.formatBasicToken().authorizationHeader },
    })
    if (response.status === 404) return null
    if (!response.ok) {
      throw new Error(`Cannot find account by email (${response.status})`)
    }
    const account = (await response.json()) as { id?: string; _id?: string }
    return account.id ?? account._id ?? null
  }

  async findOrCreateAccountByEmail(email: string): Promise<string> {
    const existingSub = await this.findAccountSubByEmail(email)
    if (existingSub) return existingSub

    const accountsUrl = this.configService.getOrThrow<string>('credenza.accountsUrl')
    const response = await fetch(`${accountsUrl}/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: this.formatBasicToken().authorizationHeader },
      body: JSON.stringify({ email }),
    })
    if (response.status === 409) {
      const sub = await this.findAccountSubByEmail(email)
      if (sub) return sub
    }
    if (!response.ok) {
      throw new Error(`Cannot create account (${response.status})`)
    }
    const account = (await response.json()) as { id?: string; _id?: string }
    const sub = account.id ?? account._id
    if (!sub) {
      throw new Error('Cannot create account: no id returned')
    }
    return sub
  }

  async verifySubIsClientAdmin(sub: string) {
    const client = await this.getActiveClient()
    return client.owner_id === sub || client.admins.includes(sub)
  }
}
