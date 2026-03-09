import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface IngestPayload {
  tenant_id: string;
  campaign_id: string;
  event_id: string;
  ip_address: string;
  user_agent: string;
  timestamp: string;
}

@Injectable()
export class EventConsumerHandler {
  private readonly logger = new Logger(EventConsumerHandler.name);

  constructor(private readonly prisma: PrismaService) {}

  private startOfDayUTC(isoTimestamp: string): Date {
    const d = new Date(isoTimestamp);
    return new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
    );
  }

  /**
   * Process a single SQS message body.
   * - Return normally → runner deletes the message.
   * - Throw → runner leaves the message for retry after visibility timeout.
   */
  async handleMessage(body: string): Promise<void> {
    let payload: IngestPayload;
    try {
      payload = JSON.parse(body) as IngestPayload;
    } catch {
      this.logger.warn(
        `Invalid message body, discarding bodyPreview=${body.slice(0, 100)}`,
      );
      return;
    }

    const {
      tenant_id,
      campaign_id,
      event_id,
      ip_address,
      user_agent,
      timestamp,
    } = payload;

    if (
      !tenant_id ||
      !campaign_id ||
      !event_id ||
      !ip_address ||
      !user_agent ||
      !timestamp
    ) {
      this.logger.warn('Missing required fields in message, discarding');
      return;
    }

    const timestampDate = new Date(timestamp);
    const date = this.startOfDayUTC(timestamp);

    try {
      await this.prisma.withTenant(tenant_id, async (tx) => {
        await tx.event.create({
          data: {
            tenantId: tenant_id,
            campaignId: campaign_id,
            eventId: event_id,
            ipAddress: ip_address,
            userAgent: user_agent,
            timestamp: timestampDate,
          },
        });
        await tx.eventAggregateDaily.upsert({
          where: {
            tenantId_campaignId_date: {
              tenantId: tenant_id,
              campaignId: campaign_id,
              date,
            },
          },
          create: {
            tenantId: tenant_id,
            campaignId: campaign_id,
            date,
            eventCount: 1,
          },
          update: {
            eventCount: { increment: 1 },
          },
        });
      });
    } catch (e: unknown) {
      const code =
        e && typeof e === 'object' && 'code' in e
          ? (e as { code: string }).code
          : undefined;
      if (code === 'P2002') {
        this.logger.log(
          `Event duplicate skipped tenantId=${tenant_id} campaignId=${campaign_id} eventId=${event_id}`,
        );
        return;
      }
      throw e;
    }

    this.logger.log(
      `Event processed tenantId=${tenant_id} campaignId=${campaign_id} eventId=${event_id}`,
    );
  }
}
