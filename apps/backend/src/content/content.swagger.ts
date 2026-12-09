import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

import { ContentStatus } from './content.schema.js'

export class PublisherContentFileBody {
  @ApiProperty({ maxLength: 255 })
  filename!: string

  @ApiProperty({ example: 'image/png' })
  mimetype!: string

  @ApiPropertyOptional()
  extension?: string

  @ApiPropertyOptional({ enum: ['content', 'preview'], default: 'content' })
  bucket?: 'content' | 'preview'

  @ApiPropertyOptional()
  label?: string
}

export class PublisherMintPricesBody {
  @ApiPropertyOptional({ type: 'integer', minimum: 0, default: 0, example: 499 })
  oneTimePrice?: number

  @ApiPropertyOptional({ type: 'integer', minimum: 0, default: 0, example: 1999 })
  lifetimePrice?: number
}

export class PublisherCreateContentBody {
  @ApiPropertyOptional({ description: 'Omit to mint a new token to the content owner asynchronously.' })
  tokenId?: string

  @ApiPropertyOptional({
    type: PublisherMintPricesBody,
    description: 'License prices in USD cents for the new token. Each omitted price defaults to zero.',
  })
  prices?: PublisherMintPricesBody

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  metadata?: Record<string, unknown>

  @ApiPropertyOptional({ type: [String] })
  tags?: string[]

  @ApiPropertyOptional({
    enum: ContentStatus,
    description: 'Status after minting, default ACTIVE. Content is DRAFT while minting and on failure.',
  })
  status?: ContentStatus

  @ApiPropertyOptional({ description: 'Publisher id to create the content for. That publisher must trust the caller.' })
  ownerId?: string

  @ApiProperty({ type: [PublisherContentFileBody] })
  files!: PublisherContentFileBody[]
}

export class PublisherUpdateContentBody {
  @ApiProperty()
  contentId!: string

  @ApiPropertyOptional()
  tokenId?: string

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  metadata?: Record<string, unknown>

  @ApiPropertyOptional({ type: [String] })
  tags?: string[]

  @ApiPropertyOptional({ enum: ContentStatus })
  status?: ContentStatus
}

export class PublisherListContentQuery {
  @ApiPropertyOptional({ description: 'Id of the last content from the previous page' })
  cursor?: string

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  limit?: number

  @ApiPropertyOptional({ description: 'Publisher id of the content owner. Defaults to the caller.' })
  ownerId?: string
}

export class PublisherContentResponse {
  @ApiProperty()
  id!: string

  @ApiProperty()
  sub!: string

  @ApiPropertyOptional()
  tokenId?: string

  @ApiProperty()
  contractAddress!: string

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  metadata?: Record<string, unknown>

  @ApiPropertyOptional({ type: [String] })
  tags?: string[]

  @ApiProperty({ enum: ContentStatus })
  status!: ContentStatus

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date
}

export class PublisherCreatedFileResponse {
  @ApiProperty()
  id!: string

  @ApiProperty()
  contentId!: string

  @ApiProperty()
  label!: string

  @ApiProperty()
  filename!: string

  @ApiProperty()
  mimetype!: string

  @ApiProperty()
  bucket!: string

  @ApiProperty()
  key!: string

  @ApiProperty({ description: 'Presigned URL for uploading this file' })
  uploadUrl!: string

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date
}

export class PublisherCreatedContentResponse extends PublisherContentResponse {
  @ApiProperty({ type: [PublisherCreatedFileResponse] })
  files!: PublisherCreatedFileResponse[]
}

export class PublisherContentListResponse {
  @ApiProperty({ type: [PublisherContentResponse] })
  items!: PublisherContentResponse[]

  @ApiProperty({ type: String, nullable: true })
  nextCursor!: string | null
}
