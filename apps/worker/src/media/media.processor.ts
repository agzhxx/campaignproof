import { HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FileProcessingStatus, Prisma, prisma } from '@campaignproof/database';
import type { Job } from 'bullmq';
import {
  MEDIA_QUEUE,
  PROCESS_MEDIA_JOB,
  type ProcessMediaJobPayload,
} from './media.constants';

@Processor(MEDIA_QUEUE, { concurrency: 2 })
export class MediaProcessor extends WorkerHost {
  private readonly logger = new Logger(MediaProcessor.name);
  private readonly storage = new S3Client({
    region: process.env.S3_REGION ?? 'us-east-1',
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? 'campaignproof',
      secretAccessKey:
        process.env.S3_SECRET_ACCESS_KEY ?? 'campaignproof-local-secret',
    },
  });

  async process(job: Job<ProcessMediaJobPayload>) {
    if (job.name !== PROCESS_MEDIA_JOB || job.data.schemaVersion !== 1) {
      throw new Error(`Unsupported media job ${job.name}`);
    }
    const asset = await prisma.fileAsset.findFirst({
      where: {
        id: job.data.fileAssetId,
        organisationId: job.data.organisationId,
      },
    });
    if (!asset) throw new Error('File asset does not exist');
    if (asset.processingStatus === FileProcessingStatus.READY) return;

    await prisma.fileAsset.update({
      where: { id: asset.id },
      data: {
        processingStatus: FileProcessingStatus.PROCESSING,
        processingProgress: 20,
        processingError: null,
      },
    });
    await job.updateProgress(20);

    try {
      const object = await this.storage.send(
        new HeadObjectCommand({ Bucket: asset.bucket, Key: asset.storageKey }),
      );
      if (
        object.ContentLength === undefined ||
        BigInt(object.ContentLength) !== asset.sizeBytes
      ) {
        throw new Error('Stored object size no longer matches the upload');
      }
      await job.updateProgress(70);
      const detectedMimeType = object.ContentType ?? asset.declaredMimeType;
      const previewStorageKey = detectedMimeType.startsWith('image/')
        ? asset.storageKey
        : null;
      await prisma.fileAsset.update({
        where: { id: asset.id },
        data: {
          detectedMimeType,
          actualSizeBytes: BigInt(object.ContentLength),
          previewStorageKey,
          processingStatus: FileProcessingStatus.READY,
          processingProgress: 100,
          processingError: null,
          metadata: mergeMetadata(asset.metadata, {
            contentType: detectedMimeType,
            etag: object.ETag,
            processedBy: 'media-worker-v1',
          }),
        },
      });
      await job.updateProgress(100);
      this.logger.log(`Processed file asset ${asset.id}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      await prisma.fileAsset.update({
        where: { id: asset.id },
        data: {
          processingStatus: FileProcessingStatus.FAILED,
          processingError: message.slice(0, 2_000),
        },
      });
      throw error;
    }
  }
}

function mergeMetadata(
  current: Prisma.JsonValue | null,
  additions: Record<string, unknown>,
): Prisma.InputJsonObject {
  const base =
    current && typeof current === 'object' && !Array.isArray(current)
      ? current
      : {};
  return { ...base, ...additions } as Prisma.InputJsonObject;
}
