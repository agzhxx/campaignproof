import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { MembershipRole } from '@campaignproof/database';
import { DatabaseService } from '../database/database.service';
import type { CreateOrganisationDto } from './dto/create-organisation.dto';

@Injectable()
export class OrganisationsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async create(
    userId: string,
    requestId: string,
    input: CreateOrganisationDto,
  ) {
    const slug = await this.availableSlug(input.name);

    return this.database.$transaction(async (transaction) => {
      const organisation = await transaction.organisation.create({
        data: {
          name: input.name.trim(),
          slug,
          timezone: input.timezone || 'UTC',
        },
      });
      await transaction.membership.create({
        data: {
          organisationId: organisation.id,
          userId,
          role: MembershipRole.OWNER,
        },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId: organisation.id,
          actorUserId: userId,
          action: 'organisation.created',
          entityType: 'organisation',
          entityId: organisation.id,
          requestId,
          metadata: { name: organisation.name },
        },
      });
      await transaction.outboxEvent.create({
        data: {
          organisationId: organisation.id,
          topic: 'organisation.created',
          payload: { organisationId: organisation.id, userId },
        },
      });

      return organisation;
    });
  }

  async getForUser(userId: string, organisationId: string) {
    const membership = await this.database.membership.findFirst({
      where: { userId, organisationId, archivedAt: null },
      include: { organisation: true },
    });
    if (!membership) {
      throw new ForbiddenException({
        code: 'ORGANISATION_ACCESS_DENIED',
        message: 'You do not have access to this organisation.',
      });
    }

    return { ...membership.organisation, role: membership.role };
  }

  private async availableSlug(name: string) {
    const base =
      name
        .trim()
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 80) || 'organisation';

    for (let suffix = 0; suffix < 100; suffix += 1) {
      const slug = suffix === 0 ? base : `${base}-${suffix + 1}`;
      const existing = await this.database.organisation.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!existing) return slug;
    }

    return `${base}-${Date.now()}`;
  }
}
