import { Test, TestingModule } from '@nestjs/testing';
import { EventConsumerHandler } from './event-consumer.service';
import { PrismaService } from '../prisma/prisma.service';

const VALID_PAYLOAD = {
  tenant_id: '00000000-0000-0000-0000-000000000001',
  campaign_id: '00000000-0000-0000-0000-000000000002',
  event_id: 'evt-unit-1',
  ip_address: '127.0.0.1',
  user_agent: 'TestAgent/1.0',
  timestamp: '2026-06-01T12:00:00.000Z',
};

describe('EventConsumerHandler', () => {
  let handler: EventConsumerHandler;
  let prisma: jest.Mocked<Pick<PrismaService, 'withTenant'>>;

  beforeEach(async () => {
    prisma = {
      withTenant: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventConsumerHandler,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    handler = module.get(EventConsumerHandler);
  });

  it('processes valid payload — calls withTenant', async () => {
    prisma.withTenant.mockResolvedValue(undefined);

    await handler.handleMessage(JSON.stringify(VALID_PAYLOAD));

    expect(prisma.withTenant).toHaveBeenCalledWith(
      VALID_PAYLOAD.tenant_id,
      expect.any(Function),
    );
  });

  it('discards invalid JSON without throwing', async () => {
    await expect(
      handler.handleMessage('not-valid-json{{{'),
    ).resolves.toBeUndefined();

    expect(prisma.withTenant).not.toHaveBeenCalled();
  });

  it('discards payload with missing required fields without throwing', async () => {
    const incomplete = { tenant_id: 'abc', campaign_id: 'def' };

    await expect(
      handler.handleMessage(JSON.stringify(incomplete)),
    ).resolves.toBeUndefined();

    expect(prisma.withTenant).not.toHaveBeenCalled();
  });

  it('handles duplicate event (P2002) without throwing', async () => {
    const p2002Error = Object.assign(new Error('Unique constraint'), {
      code: 'P2002',
    });
    prisma.withTenant.mockRejectedValue(p2002Error);

    await expect(
      handler.handleMessage(JSON.stringify(VALID_PAYLOAD)),
    ).resolves.toBeUndefined();
  });

  it('re-throws non-P2002 database errors for retry', async () => {
    const dbError = new Error('Connection lost');
    prisma.withTenant.mockRejectedValue(dbError);

    await expect(
      handler.handleMessage(JSON.stringify(VALID_PAYLOAD)),
    ).rejects.toThrow('Connection lost');
  });
});
