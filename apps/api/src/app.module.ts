import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { CrmModule } from './crm/crm.module';
import { CreatorPortalModule } from './creator-portal/creator-portal.module';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { HealthService } from './health/health.service';
import { OrganisationsModule } from './organisations/organisations.module';
import { MediaModule } from './media/media.module';
import { ReviewsModule } from './reviews/reviews.module';
import { CompletionModule } from './completion/completion.module';
import { AutomatedReviewModule } from './automated-review/automated-review.module';
import { HardeningModule } from './hardening/hardening.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    OrganisationsModule,
    CrmModule,
    CampaignsModule,
    CreatorPortalModule,
    MediaModule,
    ReviewsModule,
    CompletionModule,
    AutomatedReviewModule,
    HardeningModule,
  ],
  controllers: [HealthController],
  providers: [HealthService],
})
export class AppModule {}
