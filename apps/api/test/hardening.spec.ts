import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MetricsService,
  normalizedRoute,
} from '../src/hardening/metrics.service';
import { validateProductionConfiguration } from '../src/hardening/production-config';
import { RateLimitService } from '../src/hardening/rate-limit.service';
import { RateLimitMiddleware } from '../src/hardening/rate-limit.middleware';

describe('production hardening', () => {
  afterEach(() => {
    delete process.env.RATE_LIMIT_ENABLED;
  });

  it('limits a fixed-window client consistently', async () => {
    const rateLimits = new RateLimitService();
    const key = `test-${Date.now()}-${Math.random()}`;
    expect((await rateLimits.consume(key, 2, 60_000)).allowed).toBe(true);
    expect((await rateLimits.consume(key, 2, 60_000)).allowed).toBe(true);
    const rejected = await rateLimits.consume(key, 2, 60_000);
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterSeconds).toBeGreaterThan(0);
    await rateLimits.onModuleDestroy();
  });

  it('never rate limits liveness or dependency readiness probes', async () => {
    const consume = vi.fn();
    const middleware = new RateLimitMiddleware({ consume } as never);
    const next = vi.fn();
    await middleware.use(
      {
        originalUrl: '/api/health/ready',
        path: '/',
      } as never,
      {} as never,
      next,
    );
    expect(consume).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });

  it('normalizes identifiers and exports bounded route metrics', () => {
    const metrics = new MetricsService();
    const route = normalizedRoute(
      '/api/versions/7895e1e4-3a67-4fbd-8f1d-6faed4499309?download=true',
    );
    expect(route).toBe('/api/versions/:id');
    metrics.observe('GET', route, 200, 12.5);
    expect(metrics.render()).toContain(
      'campaignproof_http_requests_total{method="GET",route="/api/versions/:id",status="200"} 1',
    );
  });

  it('rejects unsafe production configuration', () => {
    expect(() =>
      validateProductionConfiguration({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://database',
      }),
    ).toThrow(/Missing production configuration/);
    expect(() =>
      validateProductionConfiguration({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://database',
        REDIS_URL: 'redis://redis',
        S3_ENDPOINT: 'https://objects.example.test',
        S3_PUBLIC_ENDPOINT: 'https://objects.example.test',
        S3_BUCKET: 'campaignproof',
        S3_ACCESS_KEY_ID: 'key',
        S3_SECRET_ACCESS_KEY: 'secret',
        SESSION_SECRET: 'local-development-secret-change-me',
        WEB_ORIGIN: 'https://app.example.test',
        METRICS_TOKEN: 'metrics-secret',
      }),
    ).toThrow(/SESSION_SECRET/);
  });
});
