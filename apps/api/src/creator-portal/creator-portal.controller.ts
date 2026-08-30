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
import { CreatorPortalService } from './creator-portal.service';
import { RedeemInvitationDto } from './dto/redeem-invitation.dto';

@ApiTags('creator portal')
@Controller()
export class CreatorPortalController {
  constructor(
    @Inject(CreatorPortalService) private readonly portal: CreatorPortalService,
  ) {}

  @Post('assignments/:assignmentId/invitation')
  @UseGuards(SessionGuard)
  async invite(
    @Req() req: CampaignProofRequest,
    @Param('assignmentId') assignmentId: string,
  ) {
    return {
      invitation: await this.portal.createInvitation(
        req.user!.id,
        assignmentId,
        req.requestId,
      ),
    };
  }

  @Get('creator-invitations/:token')
  async preview(@Param('token') token: string) {
    return { invitation: await this.portal.preview(token) };
  }

  @Post('creator-invitations/redeem')
  @UseGuards(SessionGuard)
  async redeem(
    @Req() req: CampaignProofRequest,
    @Body() input: RedeemInvitationDto,
  ) {
    return this.portal.redeem(req.user!, input.token, req.requestId);
  }

  @Get('creator/assignments')
  @UseGuards(SessionGuard)
  async assignments(@Req() req: CampaignProofRequest) {
    return { assignments: await this.portal.listAssignments(req.user!.id) };
  }

  @Post('assignments/:assignmentId/accept')
  @UseGuards(SessionGuard)
  async accept(
    @Req() req: CampaignProofRequest,
    @Param('assignmentId') assignmentId: string,
  ) {
    return {
      assignment: await this.portal.decide(
        req.user!.id,
        assignmentId,
        'accept',
        req.requestId,
      ),
    };
  }

  @Post('assignments/:assignmentId/decline')
  @UseGuards(SessionGuard)
  async decline(
    @Req() req: CampaignProofRequest,
    @Param('assignmentId') assignmentId: string,
  ) {
    return {
      assignment: await this.portal.decide(
        req.user!.id,
        assignmentId,
        'decline',
        req.requestId,
      ),
    };
  }
}
