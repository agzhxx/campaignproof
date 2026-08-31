import {
  Body,
  Controller,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SessionGuard } from '../auth/session.guard';
import type { CampaignProofRequest } from '../common/http/request.types';
import { AutomatedReviewService } from './automated-review.service';
import { ReviewFindingDto } from './dto/review-finding.dto';

@ApiTags('automated review')
@Controller('findings')
@UseGuards(SessionGuard)
export class AutomatedReviewController {
  constructor(
    @Inject(AutomatedReviewService)
    private readonly automatedReview: AutomatedReviewService,
  ) {}

  @Post(':findingId/review')
  async review(
    @Req() req: CampaignProofRequest,
    @Param('findingId') findingId: string,
    @Body() input: ReviewFindingDto,
  ): Promise<{ finding: Record<string, unknown> }> {
    return {
      finding: await this.automatedReview.review(
        req.user!.id,
        findingId,
        input,
        req.requestId,
      ),
    };
  }
}
