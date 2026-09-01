import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';

type Bucket = { count: number; expiresAt: number };

@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly logger = new Logger(RateLimitService.name);
  private readonly fallback = new Map<string, Bucket>();
  private readonly namespace =
    process.env.NODE_ENV === 'test' ? `test:${randomUUID()}:` : '';
  private warned = false;
  private readonly redis = new Redis(
    process.env.REDIS_URL ?? 'redis://localhost:6379',
    {
      lazyConnect: true,
      connectTimeout: 500,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
    },
  );

  constructor() {
    this.redis.on('error', () => undefined);
  }

  async consume(key: string, limit: number, windowMs: number) {
    if (process.env.RATE_LIMIT_ENABLED === 'false') {
      return { allowed: true, remaining: limit, retryAfterSeconds: 0 };
    }
    try {
      if (this.redis.status === 'wait') await this.redis.connect();
      const redisKey = `campaignproof:rate:${this.namespace}${key}`;
      const count = await this.redis.incr(redisKey);
      if (count === 1) await this.redis.pexpire(redisKey, windowMs);
      const ttl = Math.max(0, await this.redis.pttl(redisKey));
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        retryAfterSeconds: Math.max(1, Math.ceil(ttl / 1000)),
      };
    } catch {
      if (!this.warned && process.env.NODE_ENV !== 'test') {
        this.warned = true;
        this.logger.warn(
          'Redis rate-limit storage is unavailable; using the process-local safety fallback.',
        );
      }
      return this.consumeFallback(key, limit, windowMs);
    }
  }

  async onModuleDestroy() {
    if (this.redis.status !== 'end') this.redis.disconnect();
  }

  private consumeFallback(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    const existing = this.fallback.get(key);
    const bucket =
      !existing || existing.expiresAt <= now
        ? { count: 0, expiresAt: now + windowMs }
        : existing;
    bucket.count += 1;
    this.fallback.set(key, bucket);
    return {
      allowed: bucket.count <= limit,
      remaining: Math.max(0, limit - bucket.count),
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((bucket.expiresAt - now) / 1000),
      ),
    };
  }
}
