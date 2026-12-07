import {
  createTRPCProxyClient,
  httpBatchLink,
  splitLink,
  httpSubscriptionLink,
  createWSClient,
  wsLink,
  type TRPCClient,
} from '@trpc/client'
import type { inferRouterOutputs } from '@trpc/server'
import type { AppRouter } from '../server/server'
import { contentQueryCacheLink } from './content-query-cache-link'

export type { AppRouter }
export type { TRPCClient }
export type RouterOutputs = inferRouterOutputs<AppRouter>

function wsUrlFromHttp(httpUrl: string): string {
  return httpUrl.replace(/^http/, 'ws')
}

async function getAccessTokenOrUndefined(
  getAccessTokenFn?: () => string | Promise<string>,
): Promise<string | undefined> {
  if (getAccessTokenFn && typeof getAccessTokenFn === 'function') {
    return await getAccessTokenFn()
  }
  return undefined
}

export function createClient(opts: {
  trpcUrl?: string
  wsUrl?: string
  headers?: Record<string, string>
  getAccessTokenFn?: () => string | Promise<string>
}) {
  opts.trpcUrl = opts.trpcUrl || 'http://localhost:8060/trpc'

  const trpcHttpUrl = opts.trpcUrl
  const trpcWsUrl = opts.wsUrl || wsUrlFromHttp(trpcHttpUrl)

  // Only create WebSocket client if WebSocket is available (browser)
  // Falls back to httpSubscriptionLink for SSR/Node.js environments
  const subLink =
    typeof WebSocket !== 'undefined'
      ? wsLink<AppRouter>({
          client: createWSClient({
            url: trpcWsUrl,
            lazy: { enabled: true, closeMs: 1000 },
            connectionParams: async () => {
              const accessToken = await getAccessTokenOrUndefined(opts.getAccessTokenFn)
              return { Authorization: accessToken ? `Bearer ${accessToken}` : undefined }
            },
          }),
        })
      : httpSubscriptionLink({
          url: trpcHttpUrl,
          connectionParams: async () => {
            const accessToken = await getAccessTokenOrUndefined(opts.getAccessTokenFn)
            return { Authorization: accessToken ? `Bearer ${accessToken}` : undefined }
          },
        })

  return createTRPCProxyClient<AppRouter>({
    links: [
      contentQueryCacheLink(),
      splitLink({
        condition: (op) => op.type === 'subscription',
        true: subLink,
        false: httpBatchLink({
          url: trpcHttpUrl,
          headers: async () => {
            const headers: Record<string, string> = opts.headers || {}
            const accessToken = await getAccessTokenOrUndefined(opts.getAccessTokenFn)
            if (accessToken) {
              headers.Authorization = `Bearer ${accessToken}`
            }
            return headers
          },
        }),
      }),
    ],
  })
}
