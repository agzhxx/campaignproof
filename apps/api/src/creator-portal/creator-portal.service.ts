import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  MembershipRole,
  MetricCheckpoint,
} from '@campaignproof/database';
import { SessionTokenService } from '../auth/session-token.service';
import { TenantAccessService } from '../auth/tenant-access.service';
import { DatabaseService } from '../database/database.service';

const managerRoles = [MembershipRole.OWNER, MembershipRole.MANAGER];

@Injectable()
export class CreatorPortalService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(TenantAccessService) private readonly access: TenantAccessService,
    @Inject(SessionTokenService) private readonly tokens: SessionTokenService,
  ) {}

  async createInvitation(
    userId: string,
    assignmentId: string,
    requestId: string,
  ) {
    const assignment = await this.database.assignment.findUnique({
      where: { id: assignmentId },
    });
    if (!assignment) this.notFound();
    await this.access.requireMembership(
      userId,
      assignment.organisationId,
      managerRoles,
    );
    if (assignment.status !== AssignmentStatus.INVITED) {
      throw new ConflictException({
        code: 'INVALID_STATUS_TRANSITION',
        message: 'Only an invited assignment can receive an invitation link.',
      });
    }
    const { token, tokenHash } = this.tokens.create();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1_000);
    await this.database.$transaction(async (transaction) => {
      await transaction.creatorInvitation.updateMany({
        where: { assignmentId, redeemedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await transaction.creatorInvitation.create({
        data: {
          organisationId: assignment.organisationId,
          assignmentId,
          tokenHash,
          expiresAt,
        },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: assignment.organisationId,
          actorUserId: userId,
          action: 'creator_invitation.created',
          entityType: 'assignment',
          entityId: assignmentId,
          requestId,
        },
      });
    });
    return { token, expiresAt, invitePath: `/invite/${token}` };
  }

  async preview(token: string) {
    const invitation = await this.validInvitation(token);
    const assignment = await this.database.assignment.findUnique({
      where: { id: invitation.assignmentId },
      include: {
        campaign: {
          include: {
            brand: true,
            requirements: { orderBy: { position: 'asc' } },
          },
        },
        creator: true,
        deliverables: {
          include: {
            publicationProof: {
              include: { metrics: { orderBy: { capturedAt: 'asc' } } },
            },
          },
        },
      },
    });
    return serializeMoney({
      assignmentId: assignment!.id,
      creatorName: assignment!.creator.displayName,
      campaign: assignment!.campaign,
      deliverables: assignment!.deliverables,
      deadlineAt: assignment!.deadlineAt,
      feeMinor: assignment!.feeMinor,
      currency: assignment!.currency,
      expiresAt: invitation.expiresAt,
    });
  }

  async redeem(
    user: { id: string; email: string },
    token: string,
    requestId: string,
  ) {
    const invitation = await this.validInvitation(token);
    const assignment = await this.database.assignment.findUnique({
      where: { id: invitation.assignmentId },
      include: { creator: true },
    });
    if (!assignment) this.notFound();
    if (
      assignment.creator.email &&
      assignment.creator.email.toLowerCase() !== user.email.toLowerCase()
    ) {
      throw new ForbiddenException({
        code: 'INVITATION_EMAIL_MISMATCH',
        message:
          'Sign in with the email address that received this invitation.',
      });
    }
    if (assignment.creator.userId && assignment.creator.userId !== user.id) {
      throw new ForbiddenException({
        code: 'INVITATION_ALREADY_CLAIMED',
        message: 'This creator profile is linked to another account.',
      });
    }

    await this.database.$transaction(async (transaction) => {
      await transaction.creator.update({
        where: { id: assignment.creatorId },
        data: { userId: user.id },
      });
      await transaction.creatorInvitation.update({
        where: { id: invitation.id },
        data: { redeemedAt: new Date() },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: assignment.organisationId,
          actorUserId: user.id,
          action: 'creator_invitation.redeemed',
          entityType: 'assignment',
          entityId: assignment.id,
          requestId,
        },
      });
    });
    return { assignmentId: assignment.id };
  }

  async listAssignments(userId: string) {
    const assignments = await this.database.assignment.findMany({
      where: {
        creator: { userId },
        status: { not: AssignmentStatus.CANCELLED },
      },
      include: {
        campaign: {
          include: {
            brand: true,
            requirements: { orderBy: { position: 'asc' } },
          },
        },
        deliverables: {
          include: {
            publicationProof: {
              include: { metrics: { orderBy: { capturedAt: 'asc' } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return assignments.map(serializeMoney);
  }

  async decide(
    userId: string,
    assignmentId: string,
    decision: 'accept' | 'decline',
    requestId: string,
  ) {
    const assignment = await this.database.assignment.findFirst({
      where: { id: assignmentId, creator: { userId } },
    });
    if (!assignment) this.notFound();
    if (assignment.status !== AssignmentStatus.INVITED) {
      throw new ConflictException({
        code: 'INVALID_STATUS_TRANSITION',
        message: 'This assignment has already been answered.',
      });
    }
    const accepted = decision === 'accept';
    const status = accepted
      ? AssignmentStatus.ACCEPTED
      : AssignmentStatus.DECLINED;
    const updated = await this.database.$transaction(async (transaction) => {
      const result = await transaction.assignment.update({
        where: { id: assignmentId },
        data: {
          status,
          acceptedAt: accepted ? new Date() : null,
          declinedAt: accepted ? null : new Date(),
        },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: assignment.organisationId,
          actorUserId: userId,
          action: `assignment.${decision}ed`,
          entityType: 'assignment',
          entityId: assignmentId,
          requestId,
        },
      });
      await transaction.outboxEvent.create({
        data: {
          organisationId: assignment.organisationId,
          topic: `assignment.${decision}ed`,
          payload: { assignmentId, userId },
        },
      });
      return result;
    });
    return serializeMoney(updated);
  }

  private async validInvitation(token: string) {
    const invitation = await this.database.creatorInvitation.findUnique({
      where: { tokenHash: this.tokens.hash(token) },
    });
    if (
      !invitation ||
      invitation.revokedAt ||
      invitation.redeemedAt ||
      invitation.expiresAt <= new Date()
    ) {
      throw new NotFoundException({
        code: 'INVITATION_INVALID',
        message: 'This invitation is invalid or has expired.',
      });
    }
    return invitation;
  }

  private notFound(): never {
    throw new NotFoundException({
      code: 'ASSIGNMENT_NOT_FOUND',
      message: 'Assignment was not found.',
    });
  }
}

function serializeMoney<T>(value: T): T {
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
