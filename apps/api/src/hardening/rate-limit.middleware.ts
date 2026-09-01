import { Inject, Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { CampaignProofRequest } from '../common/http/request.types';
import { RateLimitService } from './rate-limit.service';

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  constructor(
    @Inject(RateLimitService) private readonly rateLimits: RateLimitService,
  ) {}

  async use(
    request: CampaignProofRequest,
    response: Response,
    next: NextFunction,
  ) {
    const path = request.originalUrl?.split('?')[0] ?? request.path;
    if (/(?:^|\/)health(?:\/|$)/.test(path)) return next();
    const isAuthentication = /\/auth\/(login|register)$/.test(path);
    const limit = isAuthentication
      ? Number(process.env.AUTH_RATE_LIMIT_MAX ?? 20)
      : Number(process.env.API_RATE_LIMIT_MAX ?? 180);
    const windowMs = isAuthentication
      ? Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS ?? 900_000)
      : Number(process.env.API_RATE_LIMIT_WINDOW_MS ?? 60_000);
    const client = request.ip || request.socket.remoteAddress || 'unknown';
    const result = await this.rateLimits.consume(
      `${isAuthentication ? 'auth' : 'api'}:${client}`,
      Math.max(1, limit),
      Math.max(1_000, windowMs),
    );
    response.setHeader('x-ratelimit-limit', String(limit));
    response.setHeader('x-ratelimit-remaining', String(result.remaining));
    if (result.allowed) return next();
    response.setHeader('retry-after', String(result.retryAfterSeconds));
    response.status(429).json({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Try again later.',
        requestId: request.requestId,
      },
    });
  }
}
