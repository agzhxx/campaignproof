import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import type { CampaignProofRequest } from '../common/http/request.types';
import { SESSION_COOKIE } from './auth.constants';
import { SessionTokenService } from './session-token.service';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SessionTokenService)
    private readonly sessionTokens: SessionTokenService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<CampaignProofRequest>();
    const token = request.cookies?.[SESSION_COOKIE] as string | undefined;

    if (!token) {
      throw new UnauthorizedException({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Sign in to continue.',
      });
    }

    const session = await this.database.session.findUnique({
      where: { tokenHash: this.sessionTokens.hash(token) },
      include: {
        user: {
          include: {
            memberships: {
              where: { archivedAt: null },
              select: { organisationId: true, role: true },
            },
          },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedException({
        code: 'SESSION_INVALID',
        message: 'Your session has expired. Sign in again.',
      });
    }

    request.sessionId = session.id;
    request.user = {
      id: session.user.id,
      email: session.user.email,
      displayName: session.user.displayName,
      memberships: session.user.memberships,
    };

    return true;
  }
}
