import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SessionGuard } from '../auth/session.guard';
import type { CampaignProofRequest } from '../common/http/request.types';
import { CreateReviewCommentDto } from './dto/create-review-comment.dto';
import {
  CreateBrandReviewLinkDto,
  ReviewDecisionDto,
} from './dto/review-decision.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('reviews')
@Controller()
@UseGuards(SessionGuard)
export class ReviewsController {
  constructor(
    @Inject(ReviewsService) private readonly reviews: ReviewsService,
  ) {}

  @Get('versions/:versionId')
  async version(
    @Req() req: CampaignProofRequest,
    @Param('versionId') versionId: string,
  ) {
    return { version: await this.reviews.detail(req.user!.id, versionId) };
  }

  @Post('versions/:versionId/comments')
  async comment(
    @Req() req: CampaignProofRequest,
    @Param('versionId') versionId: string,
    @Body() input: CreateReviewCommentDto,
  ) {
    return {
      comment: await this.reviews.comment(
        req.user!.id,
        versionId,
        input,
        req.requestId,
      ),
    };
  }

  @Post('versions/:versionId/agency-approval')
  async agencyDecision(
    @Req() req: CampaignProofRequest,
    @Param('versionId') versionId: string,
    @Body() input: ReviewDecisionDto,
  ) {
    return {
      approval: await this.reviews.agencyDecision(
        req.user!.id,
        versionId,
        input,
        req.requestId,
      ),
    };
  }

  @Post('versions/:versionId/brand-review-links')
  async createBrandLink(
    @Req() req: CampaignProofRequest,
    @Param('versionId') versionId: string,
    @Body() input: CreateBrandReviewLinkDto,
  ) {
    return {
      brandReviewLink: await this.reviews.createBrandLink(
        req.user!.id,
        versionId,
        input,
        req.requestId,
      ),
    };
  }

  @Post('brand-review-links/:linkId/revoke')
  async revokeBrandLink(
    @Req() req: CampaignProofRequest,
    @Param('linkId') linkId: string,
  ) {
    return {
      brandReviewLink: await this.reviews.revokeBrandLink(
        req.user!.id,
        linkId,
        req.requestId,
      ),
    };
  }
}

@ApiTags('brand review')
@Controller('brand-review')
export class PublicBrandReviewController {
  constructor(
    @Inject(ReviewsService) private readonly reviews: ReviewsService,
  ) {}

  @Get(':token')
  async detail(@Param('token') token: string) {
    return { version: await this.reviews.brandDetail(token) };
  }

  @Post(':token/decision')
  async decide(
    @Req() req: CampaignProofRequest,
    @Param('token') token: string,
    @Body() input: ReviewDecisionDto,
  ) {
    return {
      approval: await this.reviews.brandDecision(token, input, req.requestId),
    };
  }
}
