import { z } from 'zod'
import { registerContentFileInputSchema, registerContentInputSchema } from './content.dto.js'

const uploadFileSchema = registerContentFileInputSchema.omit({ contentId: true, key: true }).extend({
  filename: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine((name) => {
      const hasPath = name.includes('/') || name.includes('\\') || /\p{Cc}/u.test(name)
      return !hasPath && name !== '.' && name !== '..'
    }, 'Expected a filename without a path'),
  mimetype: z.string().regex(/^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/, 'Expected a MIME type'),
  extension: z.string().optional(),
})

function distinctFilenames(files: z.infer<typeof uploadFileSchema>[]) {
  return new Set(files.map((file) => file.bucket + '/' + file.filename)).size === files.length
}

const duplicateMessage = 'Each filename must be unique within its bucket'
const filesSchema = z.array(uploadFileSchema).min(1).max(100).refine(distinctFilenames, duplicateMessage)
const licensePriceSchema = z.int().nonnegative()

export const publisherCreateContentSchema = registerContentInputSchema.extend({
  files: filesSchema,
  prices: z
    .object({
      oneTimePrice: licensePriceSchema.optional(),
      lifetimePrice: licensePriceSchema.optional(),
    })
    .optional(),
})
export type TPublisherCreateContent = z.infer<typeof publisherCreateContentSchema>

export const publisherListContentSchema = z.object({
  cursor: z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  ownerId: z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .optional(),
})
export type TPublisherListContent = z.infer<typeof publisherListContentSchema>
