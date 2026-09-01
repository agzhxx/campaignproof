import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';

@Injectable()
export class StorageService {
  readonly bucket = process.env.S3_BUCKET ?? 'campaignproof';
  private readonly client = this.createClient(process.env.S3_ENDPOINT);
  private readonly publicClient = this.createClient(
    process.env.S3_PUBLIC_ENDPOINT ?? process.env.S3_ENDPOINT,
  );

  private createClient(endpoint?: string) {
    return new S3Client({
      region: process.env.S3_REGION ?? 'us-east-1',
      endpoint,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? 'campaignproof',
        secretAccessKey:
          process.env.S3_SECRET_ACCESS_KEY ?? 'campaignproof-local-secret',
      },
    });
  }

  async createUploadUrl(key: string, mimeType: string, sizeBytes: number) {
    return getSignedUrl(
      this.publicClient,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: mimeType,
        ContentLength: sizeBytes,
      }),
      { expiresIn: 15 * 60 },
    );
  }

  async createDownloadUrl(key: string) {
    return getSignedUrl(
      this.publicClient,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: 15 * 60 },
    );
  }

  async head(key: string) {
    return this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
