import { Inject, Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { CampaignProofRequest } from '../common/http/request.types';
import { MetricsService, normalizedRoute } from './metrics.service';

@Injectable()
export class ObservabilityMiddleware implements NestMiddleware {
  constructor(
    @Inject(MetricsService) private readonly metrics: MetricsService,
  ) {}

  use(request: CampaignProofRequest, response: Response, next: NextFunction) {
    const startedAt = performance.now();
    response.once('finish', () => {
      const durationMs = performance.now() - startedAt;
      const route = normalizedRoute(request.originalUrl || request.url);
      this.metrics.observe(
        request.method,
        route,
        response.statusCode,
        durationMs,
      );
      if (
        process.env.NODE_ENV !== 'test' &&
        process.env.REQUEST_LOGGING_ENABLED !== 'false'
      ) {
        console.log(
          JSON.stringify({
            level: 'info',
            event: 'http.request',
            requestId: request.requestId,
            method: request.method,
            route,
            status: response.statusCode,
            durationMs: Number(durationMs.toFixed(2)),
            userId: request.user?.id,
          }),
        );
      }
    });
    next();
  }
}
