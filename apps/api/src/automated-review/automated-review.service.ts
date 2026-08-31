import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FindingReviewStatus, MembershipRole } from '@campaignproof/database';
import { TenantAccessService } from '../auth/tenant-access.service';
import { DatabaseService } from '../database/database.service';
import type { ReviewFindingDto } from './dto/review-finding.dto';

const reviewerRoles = [MembershipRole.OWNER, MembershipRole.MANAGER];
const humanStatuses: FindingReviewStatus[] = [
  FindingReviewStatus.ACCEPTED,
  FindingReviewStatus.DISMISSED,
];

@Injectable()
export class AutomatedReviewService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(TenantAccessService) private readonly access: TenantAccessService,
  ) {}

  async review(
    userId: string,
    findingId: string,
    input: ReviewFindingDto,
    requestId: string,
  ): Promise<Record<string, unknown>> {
    const finding = await this.database.automatedFinding.findUnique({
      where: { id: findingId },
      include: { version: { select: { id: true } } },
    });
    if (!finding) {
      throw new NotFoundException({
        code: 'AUTOMATED_FINDING_NOT_FOUND',
        message: 'The automated finding was not found.',
      });
    }
    await this.access.requireMembership(
      userId,
      finding.organisationId,
      reviewerRoles,
    );
    if (!humanStatuses.includes(input.status)) {
      throw new BadRequestException({
        code: 'INVALID_FINDING_REVIEW_STATUS',
        message: 'Choose ACCEPTED or DISMISSED.',
      });
    }
    const reason = input.reason?.trim();
    if (input.status === FindingReviewStatus.DISMISSED && !reason) {
      throw new BadRequestException({
        code: 'FINDING_REVIEW_REASON_REQUIRED',
        message: 'Explain why this finding is being dismissed.',
      });
    }

    return this.database.$transaction(async (transaction) => {
      const reviewed = await transaction.automatedFinding.update({
        where: { id: findingId },
        data: {
          reviewStatus: input.status,
          reviewReason: reason,
          reviewedByUserId: userId,
        },
        include: { reviewedBy: { select: { id: true, displayName: true } } },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: finding.organisationId,
          actorUserId: userId,
          action: 'automated_finding.reviewed',
          entityType: 'automated_finding',
          entityId: findingId,
          metadata: {
            versionId: finding.version.id,
            status: input.status,
            reason,
          },
          requestId,
        },
      });
      return reviewed;
    });
  }
}
