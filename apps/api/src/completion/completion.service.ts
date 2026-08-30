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
  LedgerEntryType,
  MembershipRole,
  MetricCheckpoint,
  Prisma,
  ReviewDecision,
  ReviewStage,
} from '@campaignproof/database';
import { TenantAccessService } from '../auth/tenant-access.service';
import { DatabaseService } from '../database/database.service';
import type {
  CreateMetricSnapshotDto,
  CreatePublicationProofDto,
  MarkPaidDto,
} from './dto/completion.dto';

const financeRoles = [MembershipRole.OWNER, MembershipRole.FINANCE];
const completionReaderRoles = [
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.FINANCE,
];
const checkpointMap = {
  '24_HOURS': MetricCheckpoint.TWENTY_FOUR_HOURS,
  '7_DAYS': MetricCheckpoint.SEVEN_DAYS,
  '30_DAYS': MetricCheckpoint.THIRTY_DAYS,
  CUSTOM: MetricCheckpoint.CUSTOM,
} as const;

@Injectable()
export class CompletionService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(TenantAccessService) private readonly access: TenantAccessService,
  ) {}

  async createPublicationProof(
    userId: string,
    deliverableId: string,
    input: CreatePublicationProofDto,
    requestId: string,
  ) {
    const deliverable = await this.database.deliverable.findUnique({
      where: { id: deliverableId },
      include: {
        assignment: {
          include: { creator: true, campaign: true },
        },
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: { approvals: { orderBy: { createdAt: 'desc' } } },
        },
        publicationProof: true,
      },
    });
    if (!deliverable) this.notFound('DELIVERABLE_NOT_FOUND', 'Deliverable');
    if (deliverable.assignment.creator.userId !== userId) {
      throw new ForbiddenException({
        code: 'CREATOR_ASSIGNMENT_ACCESS_DENIED',
        message: 'Only the assigned creator can submit publication proof.',
      });
    }
    if (deliverable.publicationProof) {
      throw new ConflictException({
        code: 'PUBLICATION_PROOF_ALREADY_EXISTS',
        message: 'Publication proof has already been submitted.',
      });
    }
    if (!input.disclosureConfirmed) {
      throw new BadRequestException({
        code: 'DISCLOSURE_CONFIRMATION_REQUIRED',
        message: 'Advertising disclosure must be confirmed.',
      });
    }
    const publishedAt = new Date(input.publishedAt);
    if (publishedAt.getTime() > Date.now() + 5 * 60 * 1000) {
      throw new BadRequestException({
        code: 'INVALID_PUBLICATION_TIME',
        message: 'Publication time cannot be in the future.',
      });
    }

    const version = deliverable.versions[0];
    if (!version) {
      throw new ConflictException({
        code: 'APPROVED_VERSION_REQUIRED',
        message:
          'An approved deliverable version is required before publication.',
      });
    }
    const requiredStage = deliverable.assignment.campaign.brandReviewNeeded
      ? ReviewStage.BRAND
      : ReviewStage.AGENCY;
    const approved = version.approvals.some(
      (approval) =>
        approval.stage === requiredStage &&
        approval.decision === ReviewDecision.APPROVED,
    );
    const approvedStatus = deliverable.assignment.campaign.brandReviewNeeded
      ? DeliverableStatus.BRAND_APPROVED
      : DeliverableStatus.AGENCY_APPROVED;
    if (!approved || deliverable.status !== approvedStatus) {
      throw new ConflictException({
        code: 'APPROVED_VERSION_REQUIRED',
        message:
          'The newest deliverable version must complete its required approval.',
      });
    }

    const proof = await this.database.$transaction(async (transaction) => {
      const created = await transaction.publicationProof.create({
        data: {
          organisationId: deliverable.organisationId,
          deliverableId,
          approvedVersionId: version.id,
          submittedByUserId: userId,
          platform: input.platform.trim(),
          publicUrl: input.publicUrl,
          publishedAt,
          disclosureConfirmed: true,
          evidenceUrl: input.evidenceUrl,
        },
        include: { metrics: true },
      });
      await transaction.deliverable.update({
        where: { id: deliverableId },
        data: { status: DeliverableStatus.PUBLISHED },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: deliverable.organisationId,
          actorUserId: userId,
          action: 'publication_proof.created',
          entityType: 'deliverable',
          entityId: deliverableId,
          metadata: { proofId: created.id, approvedVersionId: version.id },
          requestId,
        },
      });
      await transaction.outboxEvent.create({
        data: {
          organisationId: deliverable.organisationId,
          topic: 'deliverable.published',
          payload: {
            deliverableId,
            proofId: created.id,
            approvedVersionId: version.id,
          },
        },
      });
      return created;
    });
    return present(proof);
  }

  async createMetricSnapshot(
    userId: string,
    proofId: string,
    input: CreateMetricSnapshotDto,
    requestId: string,
  ) {
    const proof = await this.database.publicationProof.findUnique({
      where: { id: proofId },
      include: {
        deliverable: {
          include: { assignment: { include: { creator: true } } },
        },
      },
    });
    if (!proof)
      this.notFound('PUBLICATION_PROOF_NOT_FOUND', 'Publication proof');
    if (proof.deliverable.assignment.creator.userId !== userId) {
      throw new ForbiddenException({
        code: 'CREATOR_ASSIGNMENT_ACCESS_DENIED',
        message: 'Only the assigned creator can report metrics.',
      });
    }
    const metricValues = [
      input.views,
      input.reach,
      input.likes,
      input.comments,
      input.shares,
      input.saves,
      input.clicks,
      input.conversions,
    ];
    if (metricValues.every((value) => value === undefined)) {
      throw new BadRequestException({
        code: 'METRIC_VALUE_REQUIRED',
        message: 'At least one metric value is required.',
      });
    }
    if (
      metricValues.some(
        (value) => value !== undefined && !Number.isSafeInteger(value),
      )
    ) {
      throw new BadRequestException({
        code: 'METRIC_VALUE_TOO_LARGE',
        message: 'Metric values must be safe whole numbers.',
      });
    }
    const checkpoint = checkpointMap[input.checkpoint];
    const exists = await this.database.metricSnapshot.findUnique({
      where: {
        publicationProofId_checkpoint: {
          publicationProofId: proofId,
          checkpoint,
        },
      },
    });
    if (exists) {
      throw new ConflictException({
        code: 'METRIC_CHECKPOINT_ALREADY_EXISTS',
        message: 'This reporting checkpoint has already been submitted.',
      });
    }
    const engagementCount = BigInt(
      (input.likes ?? 0) +
        (input.comments ?? 0) +
        (input.shares ?? 0) +
        (input.saves ?? 0),
    );
    const audience = input.reach ?? input.views;
    const engagementRateBps = audience
      ? Math.round((Number(engagementCount) * 10_000) / audience)
      : null;

    const metric = await this.database.$transaction(async (transaction) => {
      const created = await transaction.metricSnapshot.create({
        data: {
          organisationId: proof.organisationId,
          publicationProofId: proofId,
          reportedByUserId: userId,
          checkpoint,
          capturedAt: new Date(input.capturedAt),
          views: optionalBigInt(input.views),
          reach: optionalBigInt(input.reach),
          likes: optionalBigInt(input.likes),
          comments: optionalBigInt(input.comments),
          shares: optionalBigInt(input.shares),
          saves: optionalBigInt(input.saves),
          clicks: optionalBigInt(input.clicks),
          conversions: optionalBigInt(input.conversions),
          engagementCount,
          engagementRateBps,
        },
      });
      await transaction.deliverable.update({
        where: { id: proof.deliverableId },
        data: { status: DeliverableStatus.METRICS_COMPLETE },
      });
      await this.refreshPaymentReadiness(
        transaction,
        proof.deliverable.assignmentId,
      );
      await transaction.auditEvent.create({
        data: {
          organisationId: proof.organisationId,
          actorUserId: userId,
          action: 'metric_snapshot.created',
          entityType: 'publication_proof',
          entityId: proofId,
          metadata: { metricId: created.id, checkpoint: input.checkpoint },
          requestId,
        },
      });
      await transaction.outboxEvent.create({
        data: {
          organisationId: proof.organisationId,
          topic: 'metrics.reported',
          payload: {
            proofId,
            metricId: created.id,
            checkpoint: input.checkpoint,
          },
        },
      });
      return created;
    });
    return present(metric);
  }

  async assignmentCompletion(userId: string, assignmentId: string) {
    const assignment = await this.database.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        creator: true,
        campaign: { include: { brand: true } },
        deliverables: {
          include: {
            publicationProof: {
              include: { metrics: { orderBy: { capturedAt: 'asc' } } },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!assignment) this.notFound('ASSIGNMENT_NOT_FOUND', 'Assignment');
    if (assignment.creator.userId !== userId) {
      await this.access.requireMembership(
        userId,
        assignment.organisationId,
        completionReaderRoles,
      );
    }
    return present(assignment);
  }

  async financeSummary(userId: string, organisationId: string) {
    await this.access.requireMembership(userId, organisationId, financeRoles);
    const assignments = await this.database.assignment.findMany({
      where: { organisationId, status: { not: AssignmentStatus.CANCELLED } },
      include: {
        campaign: { select: { name: true } },
        creator: { select: { displayName: true } },
        ledgerEntries: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const rows = assignments.map((assignment) => {
      const fee = sumEntries(assignment.ledgerEntries, LedgerEntryType.FEE);
      const commission = -sumEntries(
        assignment.ledgerEntries,
        LedgerEntryType.COMMISSION,
      );
      const paid = -sumEntries(
        assignment.ledgerEntries,
        LedgerEntryType.PAYMENT,
      );
      const balance = assignment.ledgerEntries.reduce(
        (total, entry) => total + entry.amountMinor,
        0n,
      );
      return {
        id: assignment.id,
        campaignName: assignment.campaign.name,
        creatorName: assignment.creator.displayName,
        currency: assignment.currency,
        grossFeeMinor: assignment.feeMinor,
        feeMinor: assignment.feeMinor,
        commissionMinor: commission,
        netPayableMinor: fee - commission,
        paidMinor: paid,
        balanceMinor: balance,
        paymentReady: assignment.status === AssignmentStatus.PAYMENT_READY,
        paymentStatus: assignment.status,
        status: assignment.status,
        dueAt: assignment.deadlineAt,
      };
    });
    const totals = new Map<
      string,
      { outstandingMinor: bigint; paidMinor: bigint; paymentReadyMinor: bigint }
    >();
    for (const row of rows) {
      const total = totals.get(row.currency) ?? {
        outstandingMinor: 0n,
        paidMinor: 0n,
        paymentReadyMinor: 0n,
      };
      total.outstandingMinor += row.balanceMinor;
      total.paidMinor += row.paidMinor;
      if (row.paymentReady) total.paymentReadyMinor += row.balanceMinor;
      totals.set(row.currency, total);
    }
    return present({
      assignments: rows,
      totals: [...totals].map(([currency, values]) => ({
        currency,
        ...values,
      })),
    });
  }

  async markPaid(
    userId: string,
    assignmentId: string,
    idempotencyKey: string | undefined,
    input: MarkPaidDto,
    requestId: string,
  ) {
    if (!idempotencyKey?.trim() || idempotencyKey.length > 200) {
      throw new BadRequestException({
        code: 'IDEMPOTENCY_KEY_REQUIRED',
        message: 'A valid Idempotency-Key header is required.',
      });
    }
    const assignment = await this.database.assignment.findUnique({
      where: { id: assignmentId },
    });
    if (!assignment) this.notFound('ASSIGNMENT_NOT_FOUND', 'Assignment');
    await this.access.requireMembership(
      userId,
      assignment.organisationId,
      financeRoles,
    );
    if (input.currency !== assignment.currency) {
      throw new BadRequestException({
        code: 'CURRENCY_MISMATCH',
        message: 'Payment currency must match the assignment currency.',
      });
    }
    const amountMinor = BigInt(input.amountMinor);
    if (amountMinor <= 0n) {
      throw new BadRequestException({
        code: 'INVALID_PAYMENT_AMOUNT',
        message: 'Payment amount must be greater than zero.',
      });
    }

    return this.database.$transaction(
      async (transaction) => {
        const existing = await transaction.ledgerEntry.findUnique({
          where: {
            organisationId_idempotencyKey: {
              organisationId: assignment.organisationId,
              idempotencyKey: idempotencyKey.trim(),
            },
          },
        });
        if (existing) {
          if (
            existing.assignmentId !== assignmentId ||
            existing.type !== LedgerEntryType.PAYMENT ||
            existing.amountMinor !== -amountMinor ||
            existing.currency !== input.currency
          ) {
            throw new ConflictException({
              code: 'IDEMPOTENCY_KEY_REUSED',
              message:
                'This idempotency key was already used for another request.',
            });
          }
          return present(existing);
        }
        const current = await transaction.assignment.findUnique({
          where: { id: assignmentId },
          include: { ledgerEntries: true },
        });
        if (!current || current.status !== AssignmentStatus.PAYMENT_READY) {
          throw new ConflictException({
            code: 'ASSIGNMENT_NOT_PAYMENT_READY',
            message:
              'The assignment has not completed publication and reporting.',
          });
        }
        const balance = current.ledgerEntries.reduce(
          (total, entry) => total + entry.amountMinor,
          0n,
        );
        if (amountMinor !== balance) {
          throw new BadRequestException({
            code: 'PAYMENT_AMOUNT_MISMATCH',
            message:
              'Payment amount must equal the outstanding assignment balance.',
          });
        }
        const payment = await transaction.ledgerEntry.create({
          data: {
            organisationId: assignment.organisationId,
            assignmentId,
            type: LedgerEntryType.PAYMENT,
            amountMinor: -amountMinor,
            currency: input.currency,
            effectiveAt: new Date(input.paidAt),
            reference: input.reference?.trim(),
            note: input.note?.trim(),
            idempotencyKey: idempotencyKey.trim(),
            createdByUserId: userId,
          },
        });
        await transaction.assignment.update({
          where: { id: assignmentId },
          data: { status: AssignmentStatus.PAID },
        });
        await transaction.auditEvent.create({
          data: {
            organisationId: assignment.organisationId,
            actorUserId: userId,
            action: 'assignment.payment_recorded',
            entityType: 'assignment',
            entityId: assignmentId,
            metadata: {
              ledgerEntryId: payment.id,
              amountMinor: amountMinor.toString(),
              currency: input.currency,
            },
            requestId,
          },
        });
        await transaction.outboxEvent.create({
          data: {
            organisationId: assignment.organisationId,
            topic: 'assignment.paid',
            payload: {
              assignmentId,
              ledgerEntryId: payment.id,
              amountMinor: amountMinor.toString(),
              currency: input.currency,
            },
          },
        });
        return present(payment);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async refreshPaymentReadiness(
    transaction: Prisma.TransactionClient,
    assignmentId: string,
  ) {
    const assignment = await transaction.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        deliverables: {
          include: { publicationProof: { include: { metrics: true } } },
        },
      },
    });
    if (!assignment || assignment.status === AssignmentStatus.PAID) return;
    const ready =
      assignment.deliverables.length > 0 &&
      assignment.deliverables.every(
        (deliverable) =>
          deliverable.publicationProof &&
          deliverable.publicationProof.metrics.length > 0,
      );
    if (!ready) return;
    await transaction.ledgerEntry.upsert({
      where: {
        organisationId_idempotencyKey: {
          organisationId: assignment.organisationId,
          idempotencyKey: `assignment-fee:${assignment.id}`,
        },
      },
      create: {
        organisationId: assignment.organisationId,
        assignmentId: assignment.id,
        type: LedgerEntryType.FEE,
        amountMinor: assignment.feeMinor,
        currency: assignment.currency,
        effectiveAt: new Date(),
        idempotencyKey: `assignment-fee:${assignment.id}`,
      },
      update: {},
    });
    await transaction.assignment.update({
      where: { id: assignmentId },
      data: { status: AssignmentStatus.PAYMENT_READY },
    });
  }

  private notFound(code: string, entity: string): never {
    throw new NotFoundException({ code, message: `${entity} was not found.` });
  }
}

function optionalBigInt(value: number | undefined) {
  return value === undefined ? undefined : BigInt(value);
}

function sumEntries(
  entries: Array<{ type: LedgerEntryType; amountMinor: bigint }>,
  type: LedgerEntryType,
) {
  return entries
    .filter((entry) => entry.type === type)
    .reduce((total, entry) => total + entry.amountMinor, 0n);
}

function present<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (key, item) => {
      if (typeof item === 'bigint') return item.toString();
      if (key === 'checkpoint') {
        if (item === MetricCheckpoint.TWENTY_FOUR_HOURS) return '24_HOURS';
        if (item === MetricCheckpoint.SEVEN_DAYS) return '7_DAYS';
        if (item === MetricCheckpoint.THIRTY_DAYS) return '30_DAYS';
      }
      return item;
    }),
  ) as T;
}
