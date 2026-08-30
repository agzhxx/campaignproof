import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CampaignStatus, MembershipRole } from '@campaignproof/database';
import { TenantAccessService } from '../auth/tenant-access.service';
import { DatabaseService } from '../database/database.service';
import type { CreateAssignmentDto } from './dto/create-assignment.dto';
import type { CreateCampaignDto } from './dto/create-campaign.dto';

const managerRoles = [MembershipRole.OWNER, MembershipRole.MANAGER];

@Injectable()
export class CampaignsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(TenantAccessService) private readonly access: TenantAccessService,
  ) {}

  async list(userId: string, organisationId: string, search?: string) {
    await this.access.requireMembership(userId, organisationId);
    const campaigns = await this.database.campaign.findMany({
      where: {
        organisationId,
        ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
      },
      include: { brand: true, _count: { select: { assignments: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return campaigns.map(serializeMoney);
  }

  async get(userId: string, campaignId: string) {
    const campaign = await this.database.campaign.findUnique({
      where: { id: campaignId },
      include: {
        brand: true,
        requirements: { orderBy: { position: 'asc' } },
        assignments: {
          include: { creator: true, deliverables: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!campaign) this.notFound('Campaign');
    await this.access.requireMembership(userId, campaign.organisationId);
    return serializeMoney(campaign);
  }

  async create(
    userId: string,
    organisationId: string,
    requestId: string,
    input: CreateCampaignDto,
  ) {
    await this.access.requireMembership(userId, organisationId, managerRoles);
    const brand = await this.database.brand.findFirst({
      where: { id: input.brandId, organisationId, archivedAt: null },
      select: { id: true },
    });
    if (!brand) this.notFound('Brand');

    const campaign = await this.database.$transaction(async (transaction) => {
      const created = await transaction.campaign.create({
        data: {
          organisationId,
          brandId: input.brandId,
          name: input.name.trim(),
          objective: input.objective?.trim(),
          startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
          endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
          budgetMinor: input.budgetMinor
            ? BigInt(input.budgetMinor)
            : undefined,
          currency: input.currency,
          brandReviewNeeded: input.brandReviewNeeded ?? false,
          requirements: {
            create: input.requirements.map((requirement, position) => ({
              ...requirement,
              value: requirement.value.trim(),
              description: requirement.description?.trim(),
              position,
            })),
          },
        },
        include: { brand: true, requirements: true },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId,
          actorUserId: userId,
          action: 'campaign.created',
          entityType: 'campaign',
          entityId: created.id,
          requestId,
        },
      });
      return created;
    });
    return serializeMoney(campaign);
  }

  async activate(userId: string, campaignId: string, requestId: string) {
    const campaign = await this.database.campaign.findUnique({
      where: { id: campaignId },
    });
    if (!campaign) this.notFound('Campaign');
    await this.access.requireMembership(
      userId,
      campaign.organisationId,
      managerRoles,
    );
    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new ConflictException({
        code: 'INVALID_STATUS_TRANSITION',
        message: 'Only a draft campaign can be activated.',
      });
    }
    return this.database.$transaction(async (transaction) => {
      const updated = await transaction.campaign.update({
        where: { id: campaignId },
        data: { status: CampaignStatus.ACTIVE },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: campaign.organisationId,
          actorUserId: userId,
          action: 'campaign.activated',
          entityType: 'campaign',
          entityId: campaignId,
          requestId,
        },
      });
      return serializeMoney(updated);
    });
  }

  async addAssignment(
    userId: string,
    campaignId: string,
    requestId: string,
    input: CreateAssignmentDto,
  ) {
    const campaign = await this.database.campaign.findUnique({
      where: { id: campaignId },
    });
    if (!campaign) this.notFound('Campaign');
    await this.access.requireMembership(
      userId,
      campaign.organisationId,
      managerRoles,
    );
    const creator = await this.database.creator.findFirst({
      where: {
        id: input.creatorId,
        organisationId: campaign.organisationId,
        archivedAt: null,
      },
    });
    if (!creator) this.notFound('Creator');

    const assignment = await this.database.$transaction(async (transaction) => {
      const created = await transaction.assignment.create({
        data: {
          organisationId: campaign.organisationId,
          campaignId,
          creatorId: input.creatorId,
          deadlineAt: input.deadlineAt ? new Date(input.deadlineAt) : undefined,
          feeMinor: BigInt(input.feeMinor),
          currency: input.currency,
          revisionAllowance: input.revisionAllowance ?? 1,
          notes: input.notes?.trim(),
          deliverables: {
            create: input.deliverables.map((deliverable) => ({
              organisationId: campaign.organisationId,
              title: deliverable.title.trim(),
              format: deliverable.format.trim().toUpperCase(),
              dueAt: deliverable.dueAt
                ? new Date(deliverable.dueAt)
                : undefined,
            })),
          },
        },
        include: { creator: true, deliverables: true },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: campaign.organisationId,
          actorUserId: userId,
          action: 'assignment.created',
          entityType: 'assignment',
          entityId: created.id,
          requestId,
        },
      });
      return created;
    });
    return serializeMoney(assignment);
  }

  private notFound(entity: string): never {
    throw new NotFoundException({
      code: `${entity.toUpperCase()}_NOT_FOUND`,
      message: `${entity} was not found.`,
    });
  }
}

function serializeMoney<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_, item) =>
      typeof item === 'bigint' ? item.toString() : item,
    ),
  ) as T;
}
