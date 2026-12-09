import type { API_KEY_TTL_OPTIONS } from '$lib/constants/api-key'
import type { getTrpcClient } from '$lib/stores/trpc-client'

export type ApiKeyTtlOption = (typeof API_KEY_TTL_OPTIONS)[number]
export type ApiKeyTtlPreset = ApiKeyTtlOption['value']
export type ApiKeyTtl = ApiKeyTtlPreset | 'custom'

export type ApiKeyLike = {
  id: string
  createdAt: string | Date
  expiresAt: string | Date | null
  revokedAt: string | Date | null
}

type TrpcClient = ReturnType<typeof getTrpcClient>

export type ApiKeyMetadata = Awaited<ReturnType<TrpcClient['publisherApiKeys']['list']['query']>>['items'][number]

export type IssuedApiKey = Awaited<ReturnType<TrpcClient['publisherApiKeys']['issue']['mutate']>>
