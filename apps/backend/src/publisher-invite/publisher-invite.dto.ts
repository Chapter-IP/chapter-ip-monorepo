import { z } from 'zod'

import { PublisherInviteStatus } from './publisher-invite.schema.js'

export const sendPublisherInviteInputSchema = z.object({
  email: z.email().trim().toLowerCase(),
})
export type TSendPublisherInviteInput = z.infer<typeof sendPublisherInviteInputSchema>

export const publisherInviteTokenInputSchema = z.object({
  token: z.string().min(1),
})
export type TPublisherInviteTokenInput = z.infer<typeof publisherInviteTokenInputSchema>

export const publisherInviteOkOutputSchema = z.object({ ok: z.literal(true) })
export type TPublisherInviteOkOutput = z.infer<typeof publisherInviteOkOutputSchema>

export const getPublisherInviteOutputSchema = z.object({
  email: z.string(),
  status: z.enum(PublisherInviteStatus),
  expired: z.boolean(),
  isForCurrentUser: z.boolean(),
  inviter: z.object({
    title: z.string(),
    avatarUrl: z.string().optional(),
  }),
})
export type TGetPublisherInviteOutput = z.infer<typeof getPublisherInviteOutputSchema>
