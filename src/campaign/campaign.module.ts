import { Module } from '@nestjs/common';
import { TenantRolesGuard } from '../auth/tenant-roles.guard';
import { CampaignController } from './campaign.controller';
import { CampaignService } from './campaign.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [CampaignController],
  providers: [CampaignService, TenantRolesGuard],
})
export class CampaignModule {}
