import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { TenantRole } from '../common/constants/tenant-role';
import { JwtAccessGuard } from '../auth/jwt-access.guard';
import { TenantRoles } from '../auth/tenant-roles.decorator';
import { TenantRolesGuard } from '../auth/tenant-roles.guard';
import { CampaignService } from './campaign.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';

@ApiTags('Campaign')
@ApiBearerAuth('JWT-auth')
@Controller('/')
@UseGuards(JwtAccessGuard, TenantRolesGuard)
export class CampaignController {
  constructor(private readonly campaignService: CampaignService) {}

  @Post('create-campaign')
  @TenantRoles(TenantRole.ADMIN)
  @ApiOperation({
    summary: 'Create a campaign',
    description: 'Role: tenant-admin',
  })
  @ApiBody({
    type: CreateCampaignDto,
    examples: {
      withName: {
        summary: 'With name',
        value: { name: 'Summer Sale 2026' },
      },
      minimal: {
        summary: 'Minimal (no name)',
        value: {},
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Campaign created',
    content: {
      'application/json': {
        example: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          tenantId: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
          name: 'Summer Sale 2026',
          createdAt: '2026-03-05T12:00:00.000Z',
          updatedAt: '2026-03-05T12:00:00.000Z',
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - missing or invalid token',
  })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient role' })
  async createCampaign(
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: CreateCampaignDto,
  ) {
    return this.campaignService.create(tenantId, dto);
  }

  @Get('list-campaign')
  @TenantRoles(TenantRole.ADMIN, TenantRole.USER)
  @ApiOperation({
    summary: 'List campaigns (paginated)',
    description: 'Roles: tenant-admin, tenant-user',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number (1-based, default 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Items per page (1–100, default 20)',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of campaigns',
    content: {
      'application/json': {
        example: {
          data: [
            {
              id: '550e8400-e29b-41d4-a716-446655440000',
              tenantId: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
              name: 'Summer Sale 2026',
              createdAt: '2026-03-05T12:00:00.000Z',
              updatedAt: '2026-03-05T12:00:00.000Z',
            },
          ],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1, hasMore: false },
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - missing or invalid token',
  })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient role' })
  async listCampaign(
    @CurrentUser('tenantId') tenantId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.campaignService.findAll(tenantId, query);
  }

  @Get('get-campaign/:id')
  @TenantRoles(TenantRole.ADMIN, TenantRole.USER)
  @ApiOperation({
    summary: 'Get campaign by ID',
    description: 'Roles: tenant-admin, tenant-user',
  })
  @ApiParam({
    name: 'id',
    description: 'Campaign UUID',
    example: 'c3d4e5f6-a7b8-4c9d-8e1f-2a3b4c5d6e7f',
  })
  @ApiResponse({
    status: 200,
    description: 'Campaign details',
    content: {
      'application/json': {
        example: {
          id: 'c3d4e5f6-a7b8-4c9d-8e1f-2a3b4c5d6e7f',
          tenantId: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
          name: 'Summer Sale 2026',
          createdAt: '2026-03-05T12:00:00.000Z',
          updatedAt: '2026-03-05T12:00:00.000Z',
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - missing or invalid token',
  })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient role' })
  @ApiResponse({ status: 404, description: 'Campaign not found' })
  async getCampaign(
    @CurrentUser('tenantId') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.campaignService.findOne(tenantId, id);
  }
}
