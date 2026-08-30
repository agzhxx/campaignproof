import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/http/api-exception.filter';
import { requestIdMiddleware } from '../src/common/http/request-id.middleware';
import { DatabaseService } from '../src/database/database.service';

describe('direct uploads and immutable deliverable versions', () => {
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
      await database.fileAsset.deleteMany({ where: { organisationId } });
      await database.deliverableVersion.deleteMany({
        where: { organisationId },
      });
      await database.creatorInvitation.deleteMany({
        where: { organisationId },
      });
      await database.deliverable.deleteMany({ where: { organisationId } });
      await database.assignment.deleteMany({ where: { organisationId } });
      await database.campaignRequirement.deleteMany({
        where: { campaign: { organisationId } },
      });
      await database.campaign.deleteMany({ where: { organisationId } });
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

  it('uploads directly, submits once on retries, and isolates other users', async () => {
    const manager = request.agent(app.getHttpServer());
    const creator = request.agent(app.getHttpServer());
    const outsider = request.agent(app.getHttpServer());
    const creatorEmail = `media-creator-${nonce}@example.test`;

    const managerRegistration = await manager.post('/api/auth/register').send({
      email: `media-manager-${nonce}@example.test`,
      displayName: 'Media Manager',
      password: 'manager secure passphrase',
    });
    userIds.push(managerRegistration.body.user.id as string);
    const organisation = await manager.post('/api/organisations').send({
      name: `Media Org ${nonce}`,
      timezone: 'Asia/Almaty',
    });
    organisationId = organisation.body.organisation.id as string;
    const brand = await manager
      .post(`/api/organisations/${organisationId}/brands`)
      .send({ name: 'Media Brand' });
    const profile = await manager
      .post(`/api/organisations/${organisationId}/creators`)
      .send({ displayName: 'Media Creator', email: creatorEmail });
    const campaign = await manager
      .post(`/api/organisations/${organisationId}/campaigns`)
      .send({
        brandId: brand.body.brand.id,
        name: 'Media Campaign',
        currency: 'KZT',
        requirements: [],
      });
    const assignment = await manager
      .post(`/api/campaigns/${campaign.body.campaign.id}/assignments`)
      .send({
        creatorId: profile.body.creator.id,
        feeMinor: '0',
        currency: 'KZT',
        deliverables: [{ title: 'Launch image', format: 'IMAGE' }],
      });
    const deliverableId = assignment.body.assignment.deliverables[0]
      .id as string;
    const invitation = await manager
      .post(`/api/assignments/${assignment.body.assignment.id}/invitation`)
      .send();

    const creatorRegistration = await creator.post('/api/auth/register').send({
      email: creatorEmail,
      displayName: 'Media Creator',
      password: 'creator secure passphrase',
    });
    userIds.push(creatorRegistration.body.user.id as string);
    await creator
      .post('/api/creator-invitations/redeem')
      .send({ token: invitation.body.invitation.token });
    await creator
      .post(`/api/assignments/${assignment.body.assignment.id}/accept`)
      .send();

    const bytes = Buffer.from('a small valid test upload');
    const presign = await creator
      .post(`/api/deliverables/${deliverableId}/uploads/presign`)
      .send({
        filename: 'proof.txt',
        mimeType: 'text/plain',
        sizeBytes: bytes.length,
        caption: 'Immutable caption',
      });
    expect(presign.status).toBe(201);
    const upload = await fetch(presign.body.upload.url as string, {
      method: 'PUT',
      headers: { 'content-type': 'text/plain' },
      body: bytes,
    });
    expect(upload.ok).toBe(true);

    const fileAssetId = presign.body.fileAsset.id as string;
    const completed = await creator
      .post(`/api/file-assets/${fileAssetId}/complete`)
      .send();
    expect(completed.status).toBe(201);
    expect(completed.body.version.versionNumber).toBe(1);
    expect(completed.body.version.caption).toBe('Immutable caption');

    const repeated = await creator
      .post(`/api/file-assets/${fileAssetId}/complete`)
      .send();
    expect(repeated.status).toBe(201);
    expect(repeated.body.version.id).toBe(completed.body.version.id);

    const versions = await manager.get(
      `/api/deliverables/${deliverableId}/versions`,
    );
    expect(versions.status).toBe(200);
    expect(versions.body.versions).toHaveLength(1);
    expect(versions.body.versions[0].fileAsset.sizeBytes).toBe(
      bytes.length.toString(),
    );

    const outsiderRegistration = await outsider
      .post('/api/auth/register')
      .send({
        email: `media-outsider-${nonce}@example.test`,
        displayName: 'Outsider',
        password: 'outsider secure passphrase',
      });
    userIds.push(outsiderRegistration.body.user.id as string);
    const denied = await outsider.get(
      `/api/deliverables/${deliverableId}/versions`,
    );
    expect(denied.status).toBe(403);
  }, 30_000);
});
