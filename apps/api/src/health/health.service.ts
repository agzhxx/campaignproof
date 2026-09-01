import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import Redis from 'ioredis';
import { Pool } from 'pg';

@Injectable()
export class HealthService {
  async readiness() {
    const checks = await Promise.all([
      this.checkPostgres(),
      this.checkRedis(),
      this.checkObjectStorage(),
    ]);
    const ready = checks.every((check) => check.status === 'ok');
    const body = { status: ready ? 'ok' : 'error', checks };

    if (!ready) {
      throw new ServiceUnavailableException({
        code: 'DEPENDENCY_READINESS_FAILED',
        message: 'One or more required services are unavailable.',
        details: { checks },
      });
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

  private async checkObjectStorage() {
    const storage = new S3Client({
      region: process.env.S3_REGION ?? 'us-east-1',
      endpoint: process.env.S3_ENDPOINT,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? 'campaignproof',
        secretAccessKey:
          process.env.S3_SECRET_ACCESS_KEY ?? 'campaignproof-local-secret',
      },
    });
    try {
      await storage.send(
        new HeadBucketCommand({
          Bucket: process.env.S3_BUCKET ?? 'campaignproof',
        }),
      );
      return { name: 'object-storage', status: 'ok' as const };
    } catch {
      return { name: 'object-storage', status: 'error' as const };
    } finally {
      storage.destroy();
    }
  }
}
