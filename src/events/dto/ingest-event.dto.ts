import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, IsString, IsUUID, MaxLength } from 'class-validator';

export class IngestEventDto {
  @ApiProperty({
    description: 'Tenant UUID',
    example: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  })
  @IsUUID()
  tenant_id: string;

  @ApiProperty({
    description:
      'Campaign UUID. Each tenant may send events for multiple campaigns.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  campaign_id: string;

  @ApiProperty({
    description:
      'Client-provided event id for idempotency. Required so duplicate submissions do not corrupt aggregates.',
    example: 'evt_abc123',
  })
  @IsString()
  event_id: string;

  @ApiProperty({ description: 'Client IP address', example: '203.0.113.10' })
  @IsString()
  @MaxLength(45)
  ip_address: string;

  @ApiProperty({
    description: 'User agent string',
    example:
      'Mozilla/5.0 (Windows NT 10.0; rv:91.0) Gecko/20100101 Firefox/91.0',
  })
  @IsString()
  user_agent: string;

  @ApiProperty({
    description: 'Event time in UTC (ISO 8601)',
    example: '2026-03-05T12:00:00.000Z',
  })
  @IsISO8601({ strict: true })
  timestamp: string;
}
