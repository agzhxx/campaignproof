import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SessionGuard } from '../auth/session.guard';
import type { CampaignProofRequest } from '../common/http/request.types';
import { CompletionService } from './completion.service';
import {
  CreateMetricSnapshotDto,
  CreatePublicationProofDto,
  MarkPaidDto,
} from './dto/completion.dto';

@ApiTags('publication, metrics and finance')
@Controller()
@UseGuards(SessionGuard)
export class CompletionController {
  constructor(
    @Inject(CompletionService) private readonly completion: CompletionService,
  ) {}

  @Post('deliverables/:deliverableId/publication-proof')
  async createPublicationProof(
    @Req() req: CampaignProofRequest,
    @Param('deliverableId') deliverableId: string,
    @Body() input: CreatePublicationProofDto,
  ) {
    return {
      publicationProof: await this.completion.createPublicationProof(
        req.user!.id,
        deliverableId,
        input,
        req.requestId,
      ),
    };
  }

  @Post('publication-proofs/:proofId/metrics')
  async createMetricSnapshot(
    @Req() req: CampaignProofRequest,
    @Param('proofId') proofId: string,
    @Body() input: CreateMetricSnapshotDto,
  ) {
    return {
      metric: await this.completion.createMetricSnapshot(
        req.user!.id,
        proofId,
        input,
        req.requestId,
      ),
    };
  }

  @Get('assignments/:assignmentId/completion')
  async assignmentCompletion(
    @Req() req: CampaignProofRequest,
    @Param('assignmentId') assignmentId: string,
  ) {
    return {
      assignment: await this.completion.assignmentCompletion(
        req.user!.id,
        assignmentId,
      ),
    };
  }

  @Get('organisations/:organisationId/finance-summary')
  financeSummary(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') organisationId: string,
  ) {
    return this.completion.financeSummary(req.user!.id, organisationId);
  }

  @Post('assignments/:assignmentId/mark-paid')
  async markPaid(
    @Req() req: CampaignProofRequest,
    @Param('assignmentId') assignmentId: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() input: MarkPaidDto,
  ) {
    return {
      payment: await this.completion.markPaid(
        req.user!.id,
        assignmentId,
        idempotencyKey,
        input,
        req.requestId,
      ),
    };
  }
}
