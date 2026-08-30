import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  DeliverableStatus,
  FileProcessingStatus,
  MembershipRole,
  Prisma,
} from '@campaignproof/database';
import { randomUUID } from 'node:crypto';
import { TenantAccessService } from '../auth/tenant-access.service';
import { DatabaseService } from '../database/database.service';
import type { CreateUploadDto } from './dto/create-upload.dto';
import { MediaQueueService } from './media-queue.service';
import { StorageService } from './storage.service';

const uploadRoles = [MembershipRole.OWNER, MembershipRole.MANAGER];

@Injectable()
export class MediaService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(TenantAccessService) private readonly access: TenantAccessService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(MediaQueueService) private readonly queue: MediaQueueService,
  ) {}

  async presign(
    userId: string,
    deliverableId: string,
    input: CreateUploadDto,
    requestId: string,
  ) {
    const deliverable = await this.authorizedDeliverable(userId, deliverableId);
    this.requireSubmittable(deliverable.status);
    const assetId = randomUUID();
    const safeName = input.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `${deliverable.organisationId}/deliverables/${deliverable.id}/${assetId}/${safeName}`;
    const uploadUrl = await this.storage.createUploadUrl(
      storageKey,
      input.mimeType,
      input.sizeBytes,
    );
    const asset = await this.database.$transaction(async (transaction) => {
      const created = await transaction.fileAsset.create({
        data: {
          id: assetId,
          organisationId: deliverable.organisationId,
          deliverableId,
          uploadedById: userId,
          bucket: this.storage.bucket,
          storageKey,
          originalFilename: input.filename,
          declaredMimeType: input.mimeType,
          sizeBytes: BigInt(input.sizeBytes),
          metadata: input.caption
            ? { pendingCaption: input.caption }
            : undefined,
        },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: deliverable.organisationId,
          actorUserId: userId,
          action: 'file_asset.upload_authorized',
          entityType: 'file_asset',
          entityId: created.id,
          requestId,
        },
      });
      return created;
    });
    return {
      fileAsset: serialize(asset),
      upload: { method: 'PUT', url: uploadUrl, expiresInSeconds: 900 },
    };
  }

  async complete(userId: string, fileAssetId: string, requestId: string) {
    const existing = await this.database.fileAsset.findUnique({
      where: { id: fileAssetId },
      include: { deliverableVersion: true },
    });
    if (!existing) this.notFound();
    await this.authorizedDeliverable(userId, existing.deliverableId);
    if (existing.uploadedById !== userId) {
      throw new ForbiddenException({
        code: 'UPLOAD_OWNER_REQUIRED',
        message: 'Only the user who authorized this upload can complete it.',
      });
    }
    if (existing.deliverableVersion) {
      await this.enqueue(existing.id, existing.organisationId);
      return this.versionDetail(existing.deliverableVersion.id, userId);
    }

    let object;
    try {
      object = await this.storage.head(existing.storageKey);
    } catch {
      throw new BadRequestException({
        code: 'UPLOAD_NOT_FOUND',
        message: 'The object has not been uploaded to storage.',
      });
    }
    if (
      object.ContentLength === undefined ||
      BigInt(object.ContentLength) !== existing.sizeBytes
    ) {
      throw new BadRequestException({
        code: 'UPLOAD_SIZE_MISMATCH',
        message: 'The uploaded object size does not match the authorized size.',
      });
    }
    const actualSizeBytes = BigInt(object.ContentLength);

    let versionId: string;
    try {
      versionId = await this.database.$transaction(
        async (transaction) => {
          const current = await transaction.fileAsset.findUnique({
            where: { id: existing.id },
          });
          if (current?.deliverableVersionId)
            return current.deliverableVersionId;
          const currentDeliverable = await transaction.deliverable.findUnique({
            where: { id: existing.deliverableId },
            select: { status: true },
          });
          if (!currentDeliverable) this.notFound();
          this.requireSubmittable(currentDeliverable.status);
          const latest = await transaction.deliverableVersion.aggregate({
            where: { deliverableId: existing.deliverableId },
            _max: { versionNumber: true },
          });
          const metadata = existing.metadata as {
            pendingCaption?: string;
          } | null;
          const version = await transaction.deliverableVersion.create({
            data: {
              organisationId: existing.organisationId,
              deliverableId: existing.deliverableId,
              versionNumber: (latest._max.versionNumber ?? 0) + 1,
              submittedById: userId,
              caption: metadata?.pendingCaption,
            },
          });
          await transaction.fileAsset.update({
            where: { id: existing.id },
            data: {
              deliverableVersionId: version.id,
              actualSizeBytes,
              detectedMimeType: object.ContentType,
              processingStatus: FileProcessingStatus.QUEUED,
              processingProgress: 5,
            },
          });
          await transaction.deliverable.update({
            where: { id: existing.deliverableId },
            data: { status: DeliverableStatus.DRAFT_SUBMITTED },
          });
          await transaction.auditEvent.create({
            data: {
              organisationId: existing.organisationId,
              actorUserId: userId,
              action: 'deliverable_version.submitted',
              entityType: 'deliverable_version',
              entityId: version.id,
              metadata: { fileAssetId: existing.id },
              requestId,
            },
          });
          await transaction.outboxEvent.create({
            data: {
              organisationId: existing.organisationId,
              topic: 'media.processing_requested',
              payload: { schemaVersion: 1, fileAssetId: existing.id },
            },
          });
          return version.id;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          code: 'VERSION_SUBMISSION_CONFLICT',
          message: 'Another version was submitted concurrently. Please retry.',
        });
      }
      throw error;
    }
    await this.enqueue(existing.id, existing.organisationId);
    return this.versionDetail(versionId, userId);
  }

  async listVersions(userId: string, deliverableId: string) {
    await this.authorizedDeliverable(userId, deliverableId);
    const versions = await this.database.deliverableVersion.findMany({
      where: { deliverableId },
      include: { fileAsset: true },
      orderBy: { versionNumber: 'desc' },
    });
    return versions.map(serialize);
  }

  async versionDetail(versionId: string, userId: string) {
    const version = await this.database.deliverableVersion.findUnique({
      where: { id: versionId },
      include: { fileAsset: true },
    });
    if (!version) this.notFound();
    await this.authorizedDeliverable(userId, version.deliverableId);
    return serialize(version);
  }

  async progress(userId: string, fileAssetId: string) {
    const asset = await this.database.fileAsset.findUnique({
      where: { id: fileAssetId },
    });
    if (!asset) this.notFound();
    await this.authorizedDeliverable(userId, asset.deliverableId);
    return {
      fileAssetId: asset.id,
      status: asset.processingStatus,
      progress: asset.processingProgress,
      error: asset.processingError,
    };
  }

  private async enqueue(fileAssetId: string, organisationId: string) {
    await this.queue.enqueue({ schemaVersion: 1, fileAssetId, organisationId });
  }

  private async authorizedDeliverable(userId: string, deliverableId: string) {
    const deliverable = await this.database.deliverable.findUnique({
      where: { id: deliverableId },
      include: { assignment: { include: { creator: true } } },
    });
    if (!deliverable) this.notFound();
    if (deliverable.assignment.creator.userId === userId) {
      if (
        deliverable.assignment.status !== AssignmentStatus.ACCEPTED &&
        deliverable.assignment.status !== AssignmentStatus.IN_PROGRESS
      ) {
        throw new ForbiddenException({
          code: 'ASSIGNMENT_NOT_ACTIVE',
          message: 'Accept this assignment before submitting work.',
        });
      }
      return deliverable;
    }
    await this.access.requireMembership(
      userId,
      deliverable.organisationId,
      uploadRoles,
    );
    return deliverable;
  }

  private requireSubmittable(status: DeliverableStatus) {
    if (
      status !== DeliverableStatus.NOT_STARTED &&
      status !== DeliverableStatus.AGENCY_REVISION_REQUESTED &&
      status !== DeliverableStatus.BRAND_REVISION_REQUESTED
    ) {
      throw new ConflictException({
        code: 'DELIVERABLE_VERSION_LOCKED',
        message:
          'A new version can only be submitted before review or after a revision request.',
      });
    }
  }

  private notFound(): never {
    throw new NotFoundException({
      code: 'MEDIA_RESOURCE_NOT_FOUND',
      message: 'The requested media resource was not found.',
    });
  }
}

function serialize<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_, item) =>
      typeof item === 'bigint' ? item.toString() : item,
    ),
  ) as T;
}
