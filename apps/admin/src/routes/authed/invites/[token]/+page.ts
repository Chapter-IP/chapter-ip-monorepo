import { error } from '@sveltejs/kit'
import { getTrpcErrorCode } from '$lib/helpers/error'
import { getPublisherInvite } from '$lib/services/publisher-invite'
import { getTrpcClient } from '$lib/stores/trpc-client'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ params, parent }) => {
  await parent()
  try {
    return { token: params.token, invite: await getPublisherInvite(getTrpcClient(), params.token) }
  } catch (err) {
    if (getTrpcErrorCode(err) === 'NOT_FOUND') error(404, 'This invite does not exist or was replaced by a newer one.')
    throw err
  }
}
