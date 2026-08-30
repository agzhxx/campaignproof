import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';
import {
  PublicBrandReviewController,
  ReviewsController,
} from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [AuthModule, MediaModule],
  controllers: [ReviewsController, PublicBrandReviewController],
  providers: [ReviewsService],
})
export class ReviewsModule {}
