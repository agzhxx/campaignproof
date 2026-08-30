import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import Redis from 'ioredis';
import { Pool } from 'pg';

@Injectable()
export class HealthService {
  async readiness() {
    const checks = await Promise.all([this.checkPostgres(), this.checkRedis()]);
    const ready = checks.every((check) => check.status === 'ok');
    const body = { status: ready ? 'ok' : 'error', checks };

    if (!ready) {
      throw new ServiceUnavailableException(body);
    }

    return body;
  }

  private async checkPostgres() {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 2_000,
      max: 1,
    });

    try {
      await pool.query('SELECT 1');
      return { name: 'postgres', status: 'ok' as const };
    } catch {
      return { name: 'postgres', status: 'error' as const };
    } finally {
      await pool.end();
    }
  }

  private async checkRedis() {
    const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
      connectTimeout: 2_000,
      lazyConnect: true,
      maxRetriesPerRequest: 0,
    });
    redis.on('error', () => undefined);

    try {
      await redis.connect();
      await redis.ping();
      return { name: 'redis', status: 'ok' as const };
    } catch {
      return { name: 'redis', status: 'error' as const };
    } finally {
      redis.disconnect();
    }
  }
}
