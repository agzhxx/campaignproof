import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SessionGuard } from '../auth/session.guard';
import type { CampaignProofRequest } from '../common/http/request.types';
import { CampaignsService } from './campaigns.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { CreateCampaignDto } from './dto/create-campaign.dto';

@ApiTags('campaigns')
@UseGuards(SessionGuard)
@Controller()
export class CampaignsController {
  constructor(
    @Inject(CampaignsService) private readonly campaigns: CampaignsService,
  ) {}

  @Get('organisations/:organisationId/campaigns')
  async list(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Query('search') search?: string,
  ) {
    return {
      campaigns: await this.campaigns.list(req.user!.id, orgId, search),
    };
  }

  @Post('organisations/:organisationId/campaigns')
  async create(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Body() input: CreateCampaignDto,
  ) {
    return {
      campaign: await this.campaigns.create(
        req.user!.id,
        orgId,
        req.requestId,
        input,
      ),
    };
  }

  @Get('campaigns/:campaignId')
  async get(
    @Req() req: CampaignProofRequest,
    @Param('campaignId') campaignId: string,
  ) {
    return { campaign: await this.campaigns.get(req.user!.id, campaignId) };
  }

  @Post('campaigns/:campaignId/activate')
  async activate(
    @Req() req: CampaignProofRequest,
    @Param('campaignId') campaignId: string,
  ) {
    return {
      campaign: await this.campaigns.activate(
        req.user!.id,
        campaignId,
        req.requestId,
      ),
    };
  }

  @Post('campaigns/:campaignId/assignments')
  async assign(
    @Req() req: CampaignProofRequest,
    @Param('campaignId') campaignId: string,
    @Body() input: CreateAssignmentDto,
  ) {
    return {
      assignment: await this.campaigns.addAssignment(
        req.user!.id,
        campaignId,
        req.requestId,
        input,
      ),
    };
  }
}
