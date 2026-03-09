import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PaginatedResponse } from '../common/dto/paginated-response.dto';
import { Campaign } from '@prisma/client';

@Injectable()
export class CampaignService {
  private readonly logger = new Logger(CampaignService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(tenantId: string, dto: CreateCampaignDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      try {
        const campaign = await tx.campaign.create({
          data: { tenantId, ...dto },
        });
        this.logger.log(
          `Campaign created id=${campaign.id} tenantId=${tenantId} name=${campaign.name ?? '(none)'}`,
        );
        return campaign;
      } catch (err) {
        this.logger.error(
          `Failed to create campaign tenantId=${tenantId}`,
          err instanceof Error ? err.stack : String(err),
        );
        throw err;
      }
    });
  }

  async findAll(
    tenantId: string,
    pagination?: PaginationQueryDto,
  ): Promise<PaginatedResponse<Campaign>> {
    const page = pagination?.page ?? 1;
    const limit = pagination?.limit ?? 20;
    const skip = (page - 1) * limit;

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [data, total] = await Promise.all([
        tx.campaign.findMany({
          where: { tenantId },
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        tx.campaign.count({ where: { tenantId } }),
      ]);

      const totalPages = Math.ceil(total / limit);
      return {
        data,
        meta: { page, limit, total, totalPages, hasMore: page < totalPages },
      };
    });
  }

  async findOne(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const campaign = await tx.campaign.findUnique({
        where: { id, tenantId },
      });
      if (!campaign) {
        this.logger.warn(`Campaign not found id=${id} tenantId=${tenantId}`);
        throw new NotFoundException('Campaign not found');
      }
      return campaign;
    });
  }
}
