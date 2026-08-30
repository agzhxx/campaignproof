import type { MembershipRole } from '@campaignproof/database';
import type { Request } from 'express';

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  memberships: Array<{
    organisationId: string;
    role: MembershipRole;
  }>;
}

export interface CampaignProofRequest extends Request {
  requestId: string;
  sessionId?: string;
  user?: AuthenticatedUser;
}
