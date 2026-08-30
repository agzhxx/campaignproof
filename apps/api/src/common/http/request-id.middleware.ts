import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { CampaignProofRequest } from './request.types';

export function requestIdMiddleware(
  request: CampaignProofRequest,
  response: Response,
  next: NextFunction,
) {
  const suppliedRequestId = request.header('x-request-id');
  request.requestId = suppliedRequestId?.slice(0, 100) || randomUUID();
  response.setHeader('x-request-id', request.requestId);
  next();
}
