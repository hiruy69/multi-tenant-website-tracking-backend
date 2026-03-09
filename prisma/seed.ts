import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

function startOfDayUTC(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

const ACME_TENANT_ID = 'd290f1ee-6c54-4b01-90e6-d701748f0851';
const BETA_TENANT_ID = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

const ACME_SPRING_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const ACME_SUMMER_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
const ACME_BF_ID = 'c3d4e5f6-a7b8-4c9d-8e1f-2a3b4c5d6e7f';
const ACME_HOLIDAY_ID = 'd4e5f6a7-b8c9-4d0e-9f2a-3b4c5d6e7f80';
const BETA_LAUNCH_ID = 'e5f6a7b8-c9d0-4e1f-8a3b-4c5d6e7f8091';

async function main() {
  const password = 'Password123!';
  const passwordHash = await bcrypt.hash(password, 10);

  // --- Tenants (fixed IDs for reproducible examples) ---
  const acme = await prisma.tenant.upsert({
    where: { name: 'Acme Corp' },
    update: {},
    create: { id: ACME_TENANT_ID, name: 'Acme Corp' },
  });

  const beta = await prisma.tenant.upsert({
    where: { name: 'Beta Inc' },
    update: {},
    create: { id: BETA_TENANT_ID, name: 'Beta Inc' },
  });

  // --- Users ---
  const systemAdmin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: { email: 'admin@example.com', passwordHash },
  });

  const acmeAdmin = await prisma.user.upsert({
    where: { email: 'admin@acme.com' },
    update: {},
    create: { email: 'admin@acme.com', passwordHash },
  });

  const acmeUser = await prisma.user.upsert({
    where: { email: 'user@acme.com' },
    update: {},
    create: { email: 'user@acme.com', passwordHash },
  });

  const betaAdmin = await prisma.user.upsert({
    where: { email: 'admin@beta.com' },
    update: {},
    create: { email: 'admin@beta.com', passwordHash },
  });

  const betaUser = await prisma.user.upsert({
    where: { email: 'user@beta.com' },
    update: {},
    create: { email: 'user@beta.com', passwordHash },
  });

  // --- Tenant memberships ---
  const memberships = [
    { userId: systemAdmin.id, tenantId: acme.id, role: 'tenant-admin' },
    { userId: acmeAdmin.id, tenantId: acme.id, role: 'tenant-admin' },
    { userId: acmeUser.id, tenantId: acme.id, role: 'tenant-user' },
    { userId: betaAdmin.id, tenantId: beta.id, role: 'tenant-admin' },
    { userId: betaUser.id, tenantId: beta.id, role: 'tenant-user' },
  ];

  for (const m of memberships) {
    await prisma.tenantUser.upsert({
      where: { userId: m.userId },
      update: {},
      create: m,
    });
  }

  // --- Campaigns (4 for Acme, 1 for Beta) ---
  const acmeSpring = await prisma.campaign.upsert({
    where: { id: ACME_SPRING_ID },
    update: {},
    create: {
      id: ACME_SPRING_ID,
      tenantId: acme.id,
      name: 'Acme Spring Campaign',
    },
  });

  const acmeSummer = await prisma.campaign.upsert({
    where: { id: ACME_SUMMER_ID },
    update: {},
    create: { id: ACME_SUMMER_ID, tenantId: acme.id, name: 'Acme Summer Sale' },
  });

  const acmeBlackFriday = await prisma.campaign.upsert({
    where: { id: ACME_BF_ID },
    update: {},
    create: { id: ACME_BF_ID, tenantId: acme.id, name: 'Acme Black Friday' },
  });

  const acmeHoliday = await prisma.campaign.upsert({
    where: { id: ACME_HOLIDAY_ID },
    update: {},
    create: {
      id: ACME_HOLIDAY_ID,
      tenantId: acme.id,
      name: 'Acme Holiday Promo',
    },
  });

  const betaCampaign = await prisma.campaign.upsert({
    where: { id: BETA_LAUNCH_ID },
    update: {},
    create: {
      id: BETA_LAUNCH_ID,
      tenantId: beta.id,
      name: 'Beta Launch Campaign',
    },
  });

  // --- Events ---
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

  const events = [
    // Acme Spring (3 events across 2 days)
    {
      tenantId: acme.id,
      campaignId: acmeSpring.id,
      eventId: 'acme-spring-evt-1',
      ipAddress: '203.0.113.10',
      userAgent: 'Mozilla/5.0',
      timestamp: now,
    },
    {
      tenantId: acme.id,
      campaignId: acmeSpring.id,
      eventId: 'acme-spring-evt-2',
      ipAddress: '203.0.113.11',
      userAgent: 'Mozilla/5.0',
      timestamp: now,
    },
    {
      tenantId: acme.id,
      campaignId: acmeSpring.id,
      eventId: 'acme-spring-evt-3',
      ipAddress: '203.0.113.12',
      userAgent: 'Chrome/120.0',
      timestamp: yesterday,
    },
    // Acme Summer (4 events across 2 days)
    {
      tenantId: acme.id,
      campaignId: acmeSummer.id,
      eventId: 'acme-summer-evt-1',
      ipAddress: '198.51.100.1',
      userAgent: 'Safari/17.0',
      timestamp: now,
    },
    {
      tenantId: acme.id,
      campaignId: acmeSummer.id,
      eventId: 'acme-summer-evt-2',
      ipAddress: '198.51.100.2',
      userAgent: 'Safari/17.0',
      timestamp: now,
    },
    {
      tenantId: acme.id,
      campaignId: acmeSummer.id,
      eventId: 'acme-summer-evt-3',
      ipAddress: '198.51.100.3',
      userAgent: 'Chrome/120.0',
      timestamp: yesterday,
    },
    {
      tenantId: acme.id,
      campaignId: acmeSummer.id,
      eventId: 'acme-summer-evt-4',
      ipAddress: '198.51.100.4',
      userAgent: 'Chrome/120.0',
      timestamp: yesterday,
    },
    // Acme Black Friday (3 events across 3 days)
    {
      tenantId: acme.id,
      campaignId: acmeBlackFriday.id,
      eventId: 'acme-bf-evt-1',
      ipAddress: '192.0.2.10',
      userAgent: 'Firefox/121.0',
      timestamp: now,
    },
    {
      tenantId: acme.id,
      campaignId: acmeBlackFriday.id,
      eventId: 'acme-bf-evt-2',
      ipAddress: '192.0.2.11',
      userAgent: 'Firefox/121.0',
      timestamp: yesterday,
    },
    {
      tenantId: acme.id,
      campaignId: acmeBlackFriday.id,
      eventId: 'acme-bf-evt-3',
      ipAddress: '192.0.2.12',
      userAgent: 'Edge/120.0',
      timestamp: twoDaysAgo,
    },
    // Acme Holiday (2 events)
    {
      tenantId: acme.id,
      campaignId: acmeHoliday.id,
      eventId: 'acme-holiday-evt-1',
      ipAddress: '10.0.0.1',
      userAgent: 'Mozilla/5.0',
      timestamp: now,
    },
    {
      tenantId: acme.id,
      campaignId: acmeHoliday.id,
      eventId: 'acme-holiday-evt-2',
      ipAddress: '10.0.0.2',
      userAgent: 'Chrome/120.0',
      timestamp: yesterday,
    },
    // Beta Launch (2 events)
    {
      tenantId: beta.id,
      campaignId: betaCampaign.id,
      eventId: 'beta-evt-1',
      ipAddress: '198.51.100.5',
      userAgent: 'Mozilla/5.0',
      timestamp: now,
    },
    {
      tenantId: beta.id,
      campaignId: betaCampaign.id,
      eventId: 'beta-evt-2',
      ipAddress: '198.51.100.6',
      userAgent: 'Chrome/120.0',
      timestamp: yesterday,
    },
  ];

  await prisma.event.createMany({ data: events, skipDuplicates: true });

  // --- Aggregates (matching the events above) ---
  const todayDate = startOfDayUTC(now);
  const yesterdayDate = startOfDayUTC(yesterday);
  const twoDaysAgoDate = startOfDayUTC(twoDaysAgo);

  const aggregates = [
    {
      tenantId: acme.id,
      campaignId: acmeSpring.id,
      date: todayDate,
      eventCount: 2,
    },
    {
      tenantId: acme.id,
      campaignId: acmeSpring.id,
      date: yesterdayDate,
      eventCount: 1,
    },
    {
      tenantId: acme.id,
      campaignId: acmeSummer.id,
      date: todayDate,
      eventCount: 2,
    },
    {
      tenantId: acme.id,
      campaignId: acmeSummer.id,
      date: yesterdayDate,
      eventCount: 2,
    },
    {
      tenantId: acme.id,
      campaignId: acmeBlackFriday.id,
      date: todayDate,
      eventCount: 1,
    },
    {
      tenantId: acme.id,
      campaignId: acmeBlackFriday.id,
      date: yesterdayDate,
      eventCount: 1,
    },
    {
      tenantId: acme.id,
      campaignId: acmeBlackFriday.id,
      date: twoDaysAgoDate,
      eventCount: 1,
    },
    {
      tenantId: acme.id,
      campaignId: acmeHoliday.id,
      date: todayDate,
      eventCount: 1,
    },
    {
      tenantId: acme.id,
      campaignId: acmeHoliday.id,
      date: yesterdayDate,
      eventCount: 1,
    },
    {
      tenantId: beta.id,
      campaignId: betaCampaign.id,
      date: todayDate,
      eventCount: 1,
    },
    {
      tenantId: beta.id,
      campaignId: betaCampaign.id,
      date: yesterdayDate,
      eventCount: 1,
    },
  ];

  for (const agg of aggregates) {
    await prisma.eventAggregateDaily.upsert({
      where: {
        tenantId_campaignId_date: {
          tenantId: agg.tenantId,
          campaignId: agg.campaignId,
          date: agg.date,
        },
      },
      update: { eventCount: agg.eventCount },
      create: agg,
    });
  }

  console.log('Seed data created successfully.');
  console.log('');
  console.log('Demo users (all use password: Password123!):');
  console.log('  admin@example.com   - tenant-admin @ Acme Corp');
  console.log('  admin@acme.com      - tenant-admin @ Acme Corp');
  console.log('  user@acme.com       - tenant-user  @ Acme Corp');
  console.log('  admin@beta.com      - tenant-admin @ Beta Inc');
  console.log('  user@beta.com       - tenant-user  @ Beta Inc');
  console.log('');
  console.log(`Acme tenant ID: ${ACME_TENANT_ID}`);
  console.log(`Beta tenant ID: ${BETA_TENANT_ID}`);
  console.log('');
  console.log(
    'Acme campaigns: Spring, Summer Sale, Black Friday, Holiday Promo',
  );
  console.log('Beta campaigns: Launch Campaign');
  console.log(
    `Events: ${events.length} total, Aggregates: ${aggregates.length} rows`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
