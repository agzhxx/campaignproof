import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaController } from './media.controller';
import { MediaQueueService } from './media-queue.service';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';

@Module({
  imports: [AuthModule],
  controllers: [MediaController],
  providers: [MediaService, MediaQueueService, StorageService],
  exports: [MediaService, StorageService],
})
export class MediaModule {}
