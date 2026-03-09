import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateCampaignDto {
  @ApiPropertyOptional({
    description: 'Campaign name',
    example: 'Summer Sale 2026',
  })
  @IsOptional()
  @IsString()
  name?: string;
}
