import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { CampaignProofRequest } from '../common/http/request.types';
import { MetricsService } from './metrics.service';

@Controller('metrics')
export class MetricsController {
  constructor(
    @Inject(MetricsService) private readonly metrics: MetricsService,
  ) {}

  @Get()
  @Header('content-type', 'text/plain; version=0.0.4; charset=utf-8')
  read(@Req() request: CampaignProofRequest) {
    const expected = process.env.METRICS_TOKEN;
    if (!expected && process.env.NODE_ENV === 'production') {
      throw new NotFoundException();
    }
    if (expected && request.header('authorization') !== `Bearer ${expected}`) {
      throw new UnauthorizedException({
        code: 'METRICS_AUTHENTICATION_REQUIRED',
        message: 'A valid metrics token is required.',
      });
    }
    return this.metrics.render();
  }
}
