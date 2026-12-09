import { API_KEY_LIST_LIMIT } from '$lib/constants/api-key'
import { replaceApiKey } from '$lib/helpers/api-key'
import type { ApiKeyMetadata, IssuedApiKey } from '$lib/types/api-key'
import { getTrpcClient } from '$lib/stores/trpc-client'

export async function listApiKeys() {
  return getTrpcClient().publisherApiKeys.list.query({ limit: API_KEY_LIST_LIMIT })
}

export async function issueApiKey(name: string, ttlSeconds: number | null): Promise<IssuedApiKey> {
  return getTrpcClient().publisherApiKeys.issue.mutate({
    name,
    ttlSeconds,
  })
}

export async function revokeApiKey(id: string): Promise<ApiKeyMetadata> {
  return getTrpcClient().publisherApiKeys.revoke.mutate({ id })
}

export async function regenerateApiKey(
  name: string,
  activeIds: readonly string[],
  ttlSeconds: number | null,
): Promise<IssuedApiKey> {
  return replaceApiKey({
    issue: () => issueApiKey(name, ttlSeconds),
    revoke: revokeApiKey,
    activeIds,
  })
}
