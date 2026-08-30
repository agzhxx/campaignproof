import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import {
  MEDIA_QUEUE,
  PROCESS_MEDIA_JOB,
  type ProcessMediaJobPayload,
} from './media.constants';

const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');

@Injectable()
export class MediaQueueService implements OnModuleDestroy {
  private readonly queue = new Queue<ProcessMediaJobPayload>(MEDIA_QUEUE, {
    connection: {
      host: redisUrl.hostname,
      port: Number(redisUrl.port || 6379),
      username: redisUrl.username || undefined,
      password: redisUrl.password || undefined,
      tls: redisUrl.protocol === 'rediss:' ? {} : undefined,
    },
  });

  async enqueue(payload: ProcessMediaJobPayload) {
    await this.queue.add(PROCESS_MEDIA_JOB, payload, {
      jobId: payload.fileAssetId,
      attempts: 4,
      backoff: { type: 'exponential', delay: 2_000 },
      removeOnComplete: 500,
      removeOnFail: 1_000,
    });
  }

  async onModuleDestroy() {
    await this.queue.close();
  }
}
