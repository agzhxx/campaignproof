import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/http/api-exception.filter';
import { requestIdMiddleware } from '../src/common/http/request-id.middleware';
import { DatabaseService } from '../src/database/database.service';

describe('campaign creation and creator onboarding', () => {
  let app: INestApplication;
  let database: DatabaseService;
  let organisationId = '';
  const userIds: string[] = [];
  const nonce = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.use(requestIdMiddleware);
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    database = app.get(DatabaseService);
  });

  afterAll(async () => {
    if (organisationId) {
      await database.creatorInvitation.deleteMany({
        where: { organisationId },
      });
      await database.deliverable.deleteMany({ where: { organisationId } });
      await database.assignment.deleteMany({ where: { organisationId } });
      await database.campaignRequirement.deleteMany({
        where: { campaign: { organisationId } },
      });
      await database.campaign.deleteMany({ where: { organisationId } });
      await database.socialAccount.deleteMany({
        where: { creator: { organisationId } },
      });
      await database.creator.deleteMany({ where: { organisationId } });
      await database.brand.deleteMany({ where: { organisationId } });
      await database.outboxEvent.deleteMany({ where: { organisationId } });
      await database.auditEvent.deleteMany({ where: { organisationId } });
      await database.membership.deleteMany({ where: { organisationId } });
      await database.organisation.delete({ where: { id: organisationId } });
    }
    await database.session.deleteMany({ where: { userId: { in: userIds } } });
    await database.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('moves a structured assignment from manager creation to creator acceptance', async () => {
    const manager = request.agent(app.getHttpServer());
    const creator = request.agent(app.getHttpServer());
    const creatorEmail = `creator-${nonce}@example.test`;

    const managerRegistration = await manager.post('/api/auth/register').send({
      email: `manager-${nonce}@example.test`,
      displayName: 'Campaign Manager',
      password: 'manager secure passphrase',
    });
    expect(managerRegistration.status).toBe(201);
    userIds.push(managerRegistration.body.user.id as string);

    const organisation = await manager.post('/api/organisations').send({
      name: `Northstar ${nonce}`,
      timezone: 'Asia/Almaty',
    });
    organisationId = organisation.body.organisation.id as string;

    const brand = await manager
      .post(`/api/organisations/${organisationId}/brands`)
      .send({ name: 'Vela Energy', contactEmail: 'brand@example.test' });
    expect(brand.status).toBe(201);

    const creatorProfile = await manager
      .post(`/api/organisations/${organisationId}/creators`)
      .send({
        displayName: 'Ari Creator',
        email: creatorEmail,
        socialAccounts: [{ platform: 'Instagram', handle: '@ari' }],
      });
    expect(creatorProfile.status).toBe(201);

    const creatorRead = await manager.get(
      `/api/organisations/${organisationId}/creators/${creatorProfile.body.creator.id}`,
    );
    expect(creatorRead.status).toBe(200);
    expect(creatorRead.body.creator.socialAccounts[0].handle).toBe('@ari');

    const brandUpdate = await manager
      .patch(
        `/api/organisations/${organisationId}/brands/${brand.body.brand.id}`,
      )
      .send({ contactName: 'Updated Brand Reviewer' });
    expect(brandUpdate.status).toBe(200);
    expect(brandUpdate.body.brand.contactName).toBe('Updated Brand Reviewer');

    const campaign = await manager
      .post(`/api/organisations/${organisationId}/campaigns`)
      .send({
        brandId: brand.body.brand.id,
        name: 'Vela Summer Launch',
        objective: 'Introduce the summer product line.',
        budgetMinor: '18000000',
        currency: 'KZT',
        requirements: [
          { kind: 'REQUIRED', type: 'HASHTAG', value: '#VelaSummer' },
          { kind: 'REQUIRED', type: 'DISCLOSURE', value: '#ad' },
        ],
      });
    expect(campaign.status).toBe(201);
    expect(campaign.body.campaign.budgetMinor).toBe('18000000');

    const assignment = await manager
      .post(`/api/campaigns/${campaign.body.campaign.id}/assignments`)
      .send({
        creatorId: creatorProfile.body.creator.id,
        feeMinor: '5000000',
        currency: 'KZT',
        deliverables: [{ title: 'Launch Reel', format: 'REEL' }],
      });
    expect(assignment.status).toBe(201);
    expect(assignment.body.assignment.deliverables).toHaveLength(1);

    const invitation = await manager
      .post(`/api/assignments/${assignment.body.assignment.id}/invitation`)
      .send();
    expect(invitation.status).toBe(201);
    const token = invitation.body.invitation.token as string;

    const preview = await request(app.getHttpServer()).get(
      `/api/creator-invitations/${token}`,
    );
    expect(preview.status).toBe(200);
    expect(preview.body.invitation.campaign.requirements).toHaveLength(2);

    const creatorRegistration = await creator.post('/api/auth/register').send({
      email: creatorEmail,
      displayName: 'Ari Creator',
      password: 'creator secure passphrase',
    });
    expect(creatorRegistration.status).toBe(201);
    userIds.push(creatorRegistration.body.user.id as string);

    const redemption = await creator
      .post('/api/creator-invitations/redeem')
      .send({ token });
    expect(redemption.status).toBe(201);

    const acceptance = await creator
      .post(`/api/assignments/${assignment.body.assignment.id}/accept`)
      .send();
    expect(acceptance.status).toBe(201);
    expect(acceptance.body.assignment.status).toBe('ACCEPTED');

    const secondAcceptance = await creator
      .post(`/api/assignments/${assignment.body.assignment.id}/accept`)
      .send();
    expect(secondAcceptance.status).toBe(409);
    expect(secondAcceptance.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    const portal = await creator.get('/api/creator/assignments');
    expect(portal.status).toBe(200);
    expect(portal.body.assignments[0].campaign.name).toBe('Vela Summer Launch');
    expect(portal.body.assignments[0].feeMinor).toBe('5000000');
  }, 30_000);
});
