import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { EventsService } from './events.service';
import { IngestEventDto } from './dto/ingest-event.dto';

@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Throttle({ default: { ttl: 60_000, limit: 50 } })
  @Post('ingest')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Ingest tracking event',
    description:
      'Public endpoint. Validates tenant/campaign, then enqueues the event to SQS for async processing.',
  })
  @ApiBody({
    type: IngestEventDto,
    examples: {
      full: {
        summary: 'Full payload',
        value: {
          tenant_id: 'd290f1ee-6c54-4b01-90e6-d701748f0851',
          campaign_id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
          event_id: 'evt_abc123',
          ip_address: '203.0.113.10',
          user_agent: 'Mozilla/5.0',
          timestamp: '2026-03-05T12:00:00.000Z',
        },
      },
    },
  })
  @ApiResponse({
    status: 202,
    description: 'Event queued for processing',
    content: {
      'application/json': {
        example: { accepted: true, message: 'Event queued' },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Tenant or campaign not found' })
  @ApiResponse({ status: 503, description: 'Queue unavailable' })
  async ingest(@Body() dto: IngestEventDto) {
    await this.eventsService.enqueue(dto);
    return { accepted: true, message: 'Event queued' };
  }

  // TODO: REMOVE — only for testing to show the worker actually processes events
  @Get('list')
  @ApiOperation({
    summary: '[TEST] List processed events',
    description: 'No auth. Requires tenant_id. Optionally filter by event_id.',
  })
  @ApiQuery({
    name: 'tenant_id',
    required: true,
    description: 'Tenant UUID',
    example: 'd290f1ee-6c54-4b01-90e6-d701748f0851',
  })
  @ApiQuery({
    name: 'event_id',
    required: false,
    description: 'Filter by event_id',
  })
  async listEvents(
    @Query('tenant_id') tenantId: string,
    @Query('event_id') eventId?: string,
  ) {
    return this.eventsService.findAllEvents(tenantId, eventId);
  }

  // TODO: REMOVE — only for testing to show the worker actually processes events
  @Get('aggregates')
  @ApiOperation({
    summary: '[TEST] List daily aggregates',
    description:
      'No auth. Requires tenant_id. Optionally filter by campaign_id or date.',
  })
  @ApiQuery({
    name: 'tenant_id',
    required: true,
    description: 'Tenant UUID',
    example: 'd290f1ee-6c54-4b01-90e6-d701748f0851',
  })
  @ApiQuery({
    name: 'campaign_id',
    required: false,
    description: 'Filter by campaign_id',
    example: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  })
  @ApiQuery({
    name: 'date',
    required: false,
    description: 'Filter by aggregate date (YYYY-MM-DD)',
    example: null,
  })
  async listAggregates(
    @Query('tenant_id') tenantId: string,
    @Query('campaign_id') campaignId?: string,
    @Query('date') date?: string,
  ) {
    return this.eventsService.findAllAggregates(tenantId, campaignId, date);
  }
}
