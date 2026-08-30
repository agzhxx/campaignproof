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
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CampaignProofRequest } from '../common/http/request.types';
import { SessionGuard } from '../auth/session.guard';
import { CreateOrganisationDto } from './dto/create-organisation.dto';
import { OrganisationsService } from './organisations.service';

@ApiTags('organisations')
@Controller('organisations')
@UseGuards(SessionGuard)
export class OrganisationsController {
  constructor(
    @Inject(OrganisationsService)
    private readonly organisations: OrganisationsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create an organisation for the current user' })
  async create(
    @Req() request: CampaignProofRequest,
    @Body() input: CreateOrganisationDto,
  ) {
    const organisation = await this.organisations.create(
      request.user!.id,
      request.requestId,
      input,
    );
    return { organisation };
  }

  @Get(':organisationId')
  @ApiOperation({ summary: 'Read an organisation through membership access' })
  async get(
    @Req() request: CampaignProofRequest,
    @Param('organisationId') organisationId: string,
  ) {
    const organisation = await this.organisations.getForUser(
      request.user!.id,
      organisationId,
    );
    return { organisation };
  }
}
