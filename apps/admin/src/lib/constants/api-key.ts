export const DAY_SECONDS = 24 * 60 * 60

export const API_KEY_TTL_OPTIONS = [
  { value: '30d', label: '30 days', seconds: 30 * DAY_SECONDS },
  { value: '60d', label: '60 days', seconds: 60 * DAY_SECONDS },
  { value: '90d', label: '90 days', seconds: 90 * DAY_SECONDS },
  { value: '1y', label: '1 year', seconds: 365 * DAY_SECONDS },
  { value: 'never', label: 'Never expires', seconds: null },
] as const satisfies ReadonlyArray<{ value: string; label: string; seconds: number | null }>

export const MAX_API_KEY_DAYS = 365

export const MAX_API_KEY_NAME_LENGTH = 128

export const API_KEY_LIST_LIMIT = 100
