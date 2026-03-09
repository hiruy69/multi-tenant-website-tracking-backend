import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SqsService } from '../sqs/sqs.service';
import { IngestEventDto } from './dto/ingest-event.dto';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sqs: SqsService,
  ) {}

  async enqueue(dto: IngestEventDto): Promise<void> {
    const { tenant_id: tenantId, campaign_id, event_id } = dto;

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant) {
      this.logger.warn(`Enqueue failed: tenant not found tenantId=${tenantId}`);
      throw new NotFoundException('Tenant not found');
    }

    await this.prisma.withTenant(tenantId, async (tx) => {
      const campaign = await tx.campaign.findUnique({
        where: { id: campaign_id, tenantId },
      });

      if (!campaign) {
        this.logger.warn(
          `Enqueue failed: campaign not found campaignId=${campaign_id} tenantId=${tenantId}`,
        );
        throw new NotFoundException(
          'Campaign not found or does not belong to tenant',
        );
      }
    });

    try {
      await this.sqs.sendMessage(JSON.stringify(dto));
      this.logger.log(
        `Event queued tenantId=${tenantId} campaignId=${campaign_id} eventId=${event_id}`,
      );
    } catch (err) {
      this.logger.error(
        `Failed to enqueue event tenantId=${tenantId} eventId=${event_id}`,
        err instanceof Error ? err.stack : String(err),
      );
      throw new ServiceUnavailableException('Queue unavailable');
    }
  }

  // TODO: REMOVE — test-only helpers to show the worker actually processes events
  async findAllEvents(tenantId: string, eventId?: string) {
    const where = eventId ? { tenantId, eventId } : { tenantId };
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.event.findMany({ where, orderBy: { createdAt: 'desc' } }),
    );
  }

  // TODO: REMOVE — test-only helpers to show the worker actually processes events
  async findAllAggregates(
    tenantId: string,
    campaignId?: string,
    date?: string,
  ) {
    const where: { tenantId: string; campaignId?: string; date?: Date } = {
      tenantId,
    };
    if (campaignId) where.campaignId = campaignId;
    if (date) {
      const parsed = new Date(date + 'T00:00:00.000Z');
      if (!Number.isNaN(parsed.getTime())) where.date = parsed;
    }
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.eventAggregateDaily.findMany({
        where,
        orderBy: [{ date: 'desc' }],
      }),
    );
  }
}
