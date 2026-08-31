import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DeliverableStatus,
  MembershipRole,
  ReviewDecision,
  ReviewStage,
} from '@campaignproof/database';
import { createHash, randomBytes } from 'node:crypto';
import { TenantAccessService } from '../auth/tenant-access.service';
import { DatabaseService } from '../database/database.service';
import { StorageService } from '../media/storage.service';
import type { CreateReviewCommentDto } from './dto/create-review-comment.dto';
import type {
  CreateBrandReviewLinkDto,
  ReviewDecisionDto,
} from './dto/review-decision.dto';

const reviewerRoles = [MembershipRole.OWNER, MembershipRole.MANAGER];

@Injectable()
export class ReviewsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(TenantAccessService) private readonly access: TenantAccessService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  async detail(userId: string, versionId: string) {
    const version = await this.versionWithReview(versionId);
    const creatorOwnsVersion =
      version.deliverable.assignment.creator.userId === userId;
    if (!creatorOwnsVersion) {
      await this.access.requireMembership(
        userId,
        version.organisationId,
        reviewerRoles,
      );
    }
    return this.presentVersion(version);
  }

  async comment(
    userId: string,
    versionId: string,
    input: CreateReviewCommentDto,
    requestId: string,
  ) {
    const version = await this.requireManagerVersion(userId, versionId);
    const body = input.body?.trim();
    if (!body || body.length > 2000) {
      throw new BadRequestException({
        code: 'INVALID_REVIEW_COMMENT',
        message: 'A review comment between 1 and 2000 characters is required.',
      });
    }
    if (
      input.timestampMs !== undefined &&
      (!Number.isInteger(input.timestampMs) || input.timestampMs < 0)
    ) {
      throw new BadRequestException({
        code: 'INVALID_COMMENT_TIMESTAMP',
        message: 'The comment timestamp must be a positive whole number.',
      });
    }

    return this.database.$transaction(async (transaction) => {
      const comment = await transaction.reviewComment.create({
        data: {
          organisationId: version.organisationId,
          versionId,
          authorUserId: userId,
          body,
          timestampMs: input.timestampMs,
        },
        include: { author: { select: { id: true, displayName: true } } },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: version.organisationId,
          actorUserId: userId,
          action: 'review_comment.created',
          entityType: 'deliverable_version',
          entityId: versionId,
          metadata: { commentId: comment.id, timestampMs: input.timestampMs },
          requestId,
        },
      });
      return comment;
    });
  }

  async agencyDecision(
    userId: string,
    versionId: string,
    input: ReviewDecisionDto,
    requestId: string,
  ) {
    const version = await this.requireManagerVersion(userId, versionId);
    await this.requireNewest(version.deliverableId, version.id);
    this.validateDecision(input);
    if (version.deliverable.status !== DeliverableStatus.DRAFT_SUBMITTED) {
      throw new ConflictException({
        code: 'VERSION_NOT_AWAITING_AGENCY_REVIEW',
        message: 'This version is no longer awaiting an agency decision.',
      });
    }

    const nextStatus =
      input.decision === ReviewDecision.APPROVED
        ? DeliverableStatus.AGENCY_APPROVED
        : DeliverableStatus.AGENCY_REVISION_REQUESTED;
    return this.database.$transaction(async (transaction) => {
      const updated = await transaction.deliverable.updateMany({
        where: {
          id: version.deliverableId,
          status: DeliverableStatus.DRAFT_SUBMITTED,
        },
        data: { status: nextStatus },
      });
      if (updated.count !== 1) this.concurrentDecision();
      const approval = await transaction.reviewApproval.create({
        data: {
          organisationId: version.organisationId,
          versionId,
          stage: ReviewStage.AGENCY,
          decision: input.decision,
          reason: input.reason?.trim(),
          decidedByUserId: userId,
        },
        include: { decidedBy: { select: { id: true, displayName: true } } },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: version.organisationId,
          actorUserId: userId,
          action:
            input.decision === ReviewDecision.APPROVED
              ? 'deliverable_version.agency_approved'
              : 'deliverable_version.agency_revision_requested',
          entityType: 'deliverable_version',
          entityId: versionId,
          metadata: { approvalId: approval.id, decision: input.decision },
          requestId,
        },
      });
      await transaction.outboxEvent.create({
        data: {
          organisationId: version.organisationId,
          topic: 'review.agency_decided',
          payload: { schemaVersion: 1, versionId, decision: input.decision },
        },
      });
      return approval;
    });
  }

  async createBrandLink(
    userId: string,
    versionId: string,
    input: CreateBrandReviewLinkDto,
    requestId: string,
  ) {
    const version = await this.requireManagerVersion(userId, versionId);
    await this.requireNewest(version.deliverableId, version.id);
    if (!version.deliverable.assignment.campaign.brandReviewNeeded) {
      throw new ConflictException({
        code: 'BRAND_REVIEW_NOT_REQUIRED',
        message: 'Brand review is not enabled for this campaign.',
      });
    }
    if (version.deliverable.status !== DeliverableStatus.AGENCY_APPROVED) {
      throw new ConflictException({
        code: 'AGENCY_APPROVAL_REQUIRED',
        message: 'The agency must approve this version before brand review.',
      });
    }
    const expiresAt = input.expiresAt
      ? new Date(input.expiresAt)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    if (
      Number.isNaN(expiresAt.getTime()) ||
      expiresAt <= new Date() ||
      expiresAt.getTime() > Date.now() + 30 * 24 * 60 * 60 * 1000
    ) {
      throw new BadRequestException({
        code: 'INVALID_BRAND_LINK_EXPIRY',
        message: 'Brand review links must expire within the next 30 days.',
      });
    }
    const token = randomBytes(32).toString('base64url');
    const link = await this.database.$transaction(async (transaction) => {
      const created = await transaction.brandReviewLink.create({
        data: {
          organisationId: version.organisationId,
          versionId,
          tokenHash: hashToken(token),
          reviewerName: input.reviewerName?.trim(),
          reviewerEmail: input.reviewerEmail?.trim().toLowerCase(),
          createdByUserId: userId,
          expiresAt,
        },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: version.organisationId,
          actorUserId: userId,
          action: 'brand_review_link.created',
          entityType: 'brand_review_link',
          entityId: created.id,
          metadata: { versionId, expiresAt: expiresAt.toISOString() },
          requestId,
        },
      });
      return created;
    });
    return { id: link.id, token, expiresAt: link.expiresAt };
  }

  async revokeBrandLink(userId: string, linkId: string, requestId: string) {
    const link = await this.database.brandReviewLink.findUnique({
      where: { id: linkId },
    });
    if (!link) this.notFound();
    await this.access.requireMembership(
      userId,
      link.organisationId,
      reviewerRoles,
    );
    if (link.revokedAt) return { id: link.id, revokedAt: link.revokedAt };
    const revokedAt = new Date();
    await this.database.$transaction(async (transaction) => {
      await transaction.brandReviewLink.update({
        where: { id: link.id },
        data: { revokedAt },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: link.organisationId,
          actorUserId: userId,
          action: 'brand_review_link.revoked',
          entityType: 'brand_review_link',
          entityId: link.id,
          requestId,
        },
      });
    });
    return { id: link.id, revokedAt };
  }

  async brandDetail(token: string) {
    const link = await this.activeBrandLink(token);
    const version = await this.versionWithReview(link.versionId);
    return this.presentVersion(version);
  }

  async brandDecision(
    token: string,
    input: ReviewDecisionDto,
    requestId: string,
  ) {
    const link = await this.activeBrandLink(token);
    const version = await this.versionWithReview(link.versionId);
    await this.requireNewest(version.deliverableId, version.id);
    this.validateDecision(input);
    if (version.deliverable.status !== DeliverableStatus.AGENCY_APPROVED) {
      throw new ConflictException({
        code: 'AGENCY_APPROVAL_REQUIRED',
        message: 'Brand review requires the current agency-approved version.',
      });
    }

    const nextStatus =
      input.decision === ReviewDecision.APPROVED
        ? DeliverableStatus.BRAND_APPROVED
        : DeliverableStatus.BRAND_REVISION_REQUESTED;
    return this.database.$transaction(async (transaction) => {
      const consumed = await transaction.brandReviewLink.updateMany({
        where: { id: link.id, usedAt: null, revokedAt: null },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) this.concurrentDecision();
      const updated = await transaction.deliverable.updateMany({
        where: {
          id: version.deliverableId,
          status: DeliverableStatus.AGENCY_APPROVED,
        },
        data: { status: nextStatus },
      });
      if (updated.count !== 1) this.concurrentDecision();
      const approval = await transaction.reviewApproval.create({
        data: {
          organisationId: version.organisationId,
          versionId: version.id,
          stage: ReviewStage.BRAND,
          decision: input.decision,
          reason: input.reason?.trim(),
          brandReviewLinkId: link.id,
          reviewerName: link.reviewerName,
          reviewerEmail: link.reviewerEmail,
        },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: version.organisationId,
          action:
            input.decision === ReviewDecision.APPROVED
              ? 'deliverable_version.brand_approved'
              : 'deliverable_version.brand_revision_requested',
          entityType: 'deliverable_version',
          entityId: version.id,
          metadata: { approvalId: approval.id, brandReviewLinkId: link.id },
          requestId,
        },
      });
      await transaction.outboxEvent.create({
        data: {
          organisationId: version.organisationId,
          topic: 'review.brand_decided',
          payload: {
            schemaVersion: 1,
            versionId: version.id,
            decision: input.decision,
          },
        },
      });
      return approval;
    });
  }

  private async requireManagerVersion(userId: string, versionId: string) {
    const version = await this.versionWithReview(versionId);
    await this.access.requireMembership(
      userId,
      version.organisationId,
      reviewerRoles,
    );
    return version;
  }

  private async versionWithReview(versionId: string) {
    const version = await this.database.deliverableVersion.findUnique({
      where: { id: versionId },
      include: {
        fileAsset: true,
        comments: {
          include: { author: { select: { id: true, displayName: true } } },
          orderBy: { createdAt: 'asc' },
        },
        approvals: {
          include: { decidedBy: { select: { id: true, displayName: true } } },
          orderBy: { createdAt: 'asc' },
        },
        automatedFindings: {
          include: {
            reviewedBy: { select: { id: true, displayName: true } },
            requirement: {
              select: { id: true, kind: true, type: true, value: true },
            },
          },
          orderBy: [{ severity: 'desc' }, { createdAt: 'asc' }],
        },
        deliverable: {
          include: {
            assignment: {
              include: {
                creator: true,
                campaign: { include: { brand: true } },
              },
            },
          },
        },
      },
    });
    if (!version) this.notFound();
    return version;
  }

  private async activeBrandLink(token: string) {
    if (!token || token.length < 20) this.notFound();
    const link = await this.database.brandReviewLink.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!link) this.notFound();
    if (link.revokedAt || link.usedAt || link.expiresAt <= new Date()) {
      throw new ForbiddenException({
        code: 'BRAND_REVIEW_LINK_INACTIVE',
        message: 'This brand review link is expired, revoked, or already used.',
      });
    }
    return link;
  }

  private async requireNewest(deliverableId: string, versionId: string) {
    const latest = await this.database.deliverableVersion.findFirst({
      where: { deliverableId },
      orderBy: { versionNumber: 'desc' },
      select: { id: true },
    });
    if (latest?.id !== versionId) {
      throw new ConflictException({
        code: 'STALE_DELIVERABLE_VERSION',
        message: 'Only the newest deliverable version can be reviewed.',
      });
    }
  }

  private validateDecision(input: ReviewDecisionDto) {
    if (!Object.values(ReviewDecision).includes(input.decision)) {
      throw new BadRequestException({
        code: 'INVALID_REVIEW_DECISION',
        message: 'Choose APPROVED or REVISION_REQUESTED.',
      });
    }
    if (
      input.decision === ReviewDecision.REVISION_REQUESTED &&
      !input.reason?.trim()
    ) {
      throw new BadRequestException({
        code: 'REVISION_REASON_REQUIRED',
        message: 'Explain what the creator needs to revise.',
      });
    }
  }

  private async presentVersion<
    T extends Awaited<ReturnType<ReviewsService['versionWithReview']>>,
  >(version: T) {
    const raw = serialize(version) as Record<string, any>;
    raw.captionText = raw.caption;
    if (raw.fileAsset) {
      const downloadKey = version.fileAsset!.storageKey;
      const previewKey = version.fileAsset!.previewStorageKey;
      raw.fileAsset.downloadUrl =
        await this.storage.createDownloadUrl(downloadKey);
      if (previewKey) {
        raw.fileAsset.previewUrl =
          await this.storage.createDownloadUrl(previewKey);
      }
      const metadata = (raw.fileAsset.metadata ?? {}) as Record<
        string,
        unknown
      >;
      Object.assign(raw.fileAsset, metadata);
    }
    return raw;
  }

  private concurrentDecision(): never {
    throw new ConflictException({
      code: 'REVIEW_ALREADY_DECIDED',
      message: 'Another reviewer has already decided this version.',
    });
  }

  private notFound(): never {
    throw new NotFoundException({
      code: 'REVIEW_RESOURCE_NOT_FOUND',
      message: 'The requested review resource was not found.',
    });
  }
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function serialize<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_, item) =>
      typeof item === 'bigint' ? item.toString() : item,
    ),
  ) as T;
}
