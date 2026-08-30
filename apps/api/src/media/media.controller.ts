import {
  Body,
  Controller,
  Get,
  Inject,
  MessageEvent,
  Param,
  Post,
  Req,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { interval, map, type Observable, startWith, switchMap } from 'rxjs';
import { SessionGuard } from '../auth/session.guard';
import type { CampaignProofRequest } from '../common/http/request.types';
import { CreateUploadDto } from './dto/create-upload.dto';
import { MediaService } from './media.service';

@ApiTags('media and versions')
@Controller()
@UseGuards(SessionGuard)
export class MediaController {
  constructor(@Inject(MediaService) private readonly media: MediaService) {}

  @Post('deliverables/:deliverableId/uploads/presign')
  presign(
    @Req() req: CampaignProofRequest,
    @Param('deliverableId') deliverableId: string,
    @Body() input: CreateUploadDto,
  ): Promise<unknown> {
    return this.media.presign(
      req.user!.id,
      deliverableId,
      input,
      req.requestId,
    );
  }

  @Post('file-assets/:fileAssetId/complete')
  async complete(
    @Req() req: CampaignProofRequest,
    @Param('fileAssetId') fileAssetId: string,
  ): Promise<unknown> {
    return {
      version: await this.media.complete(
        req.user!.id,
        fileAssetId,
        req.requestId,
      ),
    };
  }

  @Get('deliverables/:deliverableId/versions')
  async versions(
    @Req() req: CampaignProofRequest,
    @Param('deliverableId') deliverableId: string,
  ): Promise<unknown> {
    return {
      versions: await this.media.listVersions(req.user!.id, deliverableId),
    };
  }

  @Get('deliverable-versions/:versionId')
  async version(
    @Req() req: CampaignProofRequest,
    @Param('versionId') versionId: string,
  ): Promise<unknown> {
    return { version: await this.media.versionDetail(versionId, req.user!.id) };
  }

  @Sse('file-assets/:fileAssetId/progress')
  progress(
    @Req() req: CampaignProofRequest,
    @Param('fileAssetId') fileAssetId: string,
  ): Observable<MessageEvent> {
    return interval(1_000).pipe(
      startWith(0),
      switchMap(() => this.media.progress(req.user!.id, fileAssetId)),
      map((data): MessageEvent => ({ type: 'media-progress', data })),
    );
  }
}
