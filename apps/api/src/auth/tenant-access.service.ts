import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { MembershipRole } from '@campaignproof/database';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class TenantAccessService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async requireMembership(
    userId: string,
    organisationId: string,
    allowedRoles?: MembershipRole[],
  ) {
    const membership = await this.database.membership.findFirst({
      where: { userId, organisationId, archivedAt: null },
    });
    if (
      !membership ||
      (allowedRoles && !allowedRoles.includes(membership.role))
    ) {
      throw new ForbiddenException({
        code: 'ORGANISATION_ACCESS_DENIED',
        message: 'You do not have permission to perform this action.',
      });
    }
    return membership;
  }
}
