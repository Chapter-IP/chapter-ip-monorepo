import { z } from 'zod'

const idSchema = z.string().regex(/^[a-f\d]{24}$/i)

export const issueApiKeyInputSchema = z.object({
  name: z.string().trim().min(1).max(128),
  ttlSeconds: z.int().positive().nullable(),
})
export type TIssueApiKeyInput = z.infer<typeof issueApiKeyInputSchema>

export const apiKeyMetadataSchema = z.object({
  id: idSchema,
  name: z.string(),
  createdAt: z.date(),
  expiresAt: z.date().nullable(),
  revokedAt: z.date().nullable(),
})
export type TApiKeyMetadata = z.infer<typeof apiKeyMetadataSchema>

export const issueApiKeyOutputSchema = apiKeyMetadataSchema.extend({ apiKey: z.string() })
export type TIssueApiKeyOutput = z.infer<typeof issueApiKeyOutputSchema>
export const listApiKeysInputSchema = z
  .object({
    cursor: idSchema.optional(),
    limit: z.int().min(1).max(100).default(50),
  })
  .prefault({})
export type TListApiKeysInput = z.infer<typeof listApiKeysInputSchema>
export const listApiKeysOutputSchema = z.object({
  items: z.array(apiKeyMetadataSchema),
  nextCursor: idSchema.nullable(),
})
export type TListApiKeysOutput = z.infer<typeof listApiKeysOutputSchema>
export const revokeApiKeyInputSchema = z.object({ id: idSchema })
export const apiKeyIdentitySchema = z.object({ publisherId: idSchema, apiKeyId: idSchema })
export type TApiKeyIdentity = z.infer<typeof apiKeyIdentitySchema>
