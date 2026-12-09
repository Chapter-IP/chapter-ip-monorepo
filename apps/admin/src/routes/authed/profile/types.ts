import type { IssuedApiKey } from '$lib/types/api-key'

export enum HistoryTabs {
  CRED_BALANCE = 'cred',
  CONTENT_NFT = 'contentNft',
  LICENSES_NFT = 'licenseNft',
}

export type ApiKeyDialogProps = {
  mode: 'create' | 'regenerate'
  initialName: string
  onConfirm: (name: string, ttlSeconds: number | null) => Promise<IssuedApiKey>
}
