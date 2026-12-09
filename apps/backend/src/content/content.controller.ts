import { BadRequestException, Body, Controller, Get, Patch, Post, Query, Req, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import type { ZodType } from 'zod'

import { PublisherApiKeyGuard, type PublisherApiKeyRequest } from '../publisher/api-key/publisher-api-key.guard.js'
import { updateContentMetadataInputSchema } from './content.dto.js'
import { publisherCreateContentSchema, publisherListContentSchema } from './content-registration.dto.js'
import { ContentService } from './content.service.js'
import {
  PublisherContentListResponse,
  PublisherContentResponse,
  PublisherCreateContentBody,
  PublisherCreatedContentResponse,
  PublisherListContentQuery,
  PublisherUpdateContentBody,
} from './content.swagger.js'

function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body)
  if (!result.success) throw new BadRequestException({ message: 'Invalid request body', issues: result.error.issues })
  return result.data
}

@ApiTags('Publisher contents')
@ApiSecurity('publisher-api-key')
@ApiUnauthorizedResponse({ description: 'Missing or invalid publisher API key' })
@Controller('publisher/contents')
@UseGuards(PublisherApiKeyGuard)
export class ContentController {
  constructor(private readonly contents: ContentService) {}

  @Get()
  @ApiOperation({ summary: 'List content for the caller or for an owner id' })
  @ApiOkResponse({ type: PublisherContentListResponse })
  @ApiBadRequestResponse({ description: 'Invalid query' })
  @ApiNotFoundResponse({ description: 'Publisher is not found' })
  list(@Req() req: PublisherApiKeyRequest, @Query() query: PublisherListContentQuery) {
    return this.contents.listPublisherContent(
      req.apiKeyIdentity.publisherId,
      parseBody(publisherListContentSchema, query),
    )
  }

  @Patch()
  @ApiOperation({ summary: 'Update content metadata, tags, status, or token id' })
  @ApiOkResponse({ type: PublisherContentResponse })
  @ApiBadRequestResponse({ description: 'Invalid request body' })
  @ApiForbiddenResponse({ description: 'The caller cannot update this content' })
  @ApiNotFoundResponse({ description: 'Content is not found' })
  update(@Req() req: PublisherApiKeyRequest, @Body() body: PublisherUpdateContentBody) {
    return this.contents.updatePublisherContent(
      req.apiKeyIdentity.publisherId,
      parseBody(updateContentMetadataInputSchema, body),
    )
  }

  @Post()
  @ApiOperation({ summary: 'Create content, store its files, and return an upload URL for each file' })
  @ApiCreatedResponse({ type: PublisherCreatedContentResponse })
  @ApiBadRequestResponse({ description: 'Invalid request body' })
  @ApiForbiddenResponse({ description: 'The owner does not trust this publisher, or does not hold the token' })
  @ApiConflictResponse({ description: 'Content or file is already registered' })
  create(@Req() req: PublisherApiKeyRequest, @Body() body: PublisherCreateContentBody) {
    return this.contents.createPublisherContent(
      req.apiKeyIdentity.publisherId,
      parseBody(publisherCreateContentSchema, body),
    )
  }
}
