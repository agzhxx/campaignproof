import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AutomatedReviewController } from './automated-review.controller';
import { AutomatedReviewService } from './automated-review.service';

@Module({
  imports: [AuthModule],
  controllers: [AutomatedReviewController],
  providers: [AutomatedReviewService],
})
export class AutomatedReviewModule {}
