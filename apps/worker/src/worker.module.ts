import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MEDIA_QUEUE } from './media/media.constants';
import { MediaProcessor } from './media/media.processor';

const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');

@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: redisUrl.hostname,
        port: Number(redisUrl.port || 6379),
        username: redisUrl.username || undefined,
        password: redisUrl.password || undefined,
        tls: redisUrl.protocol === 'rediss:' ? {} : undefined,
      },
    }),
    BullModule.registerQueue({ name: MEDIA_QUEUE }),
  ],
  providers: [MediaProcessor],
})
export class WorkerModule {}
