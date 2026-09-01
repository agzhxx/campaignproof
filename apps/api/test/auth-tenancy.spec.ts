import { DatabaseService } from '../src/database/database.service';
import { requestIdMiddleware } from '../src/common/http/request-id.middleware';
import { ApiExceptionFilter } from '../src/common/http/api-exception.filter';
import { AppModule } from '../src/app.module';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('authentication and tenant isolation', () => {
  let app: INestApplication;
  let database: DatabaseService;
  const nonce = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const firstEmail = `owner-a-${nonce}@example.test`;
  const secondEmail = `owner-b-${nonce}@example.test`;
  const organisationIds: string[] = [];
  const userIds: string[] = [];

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
    if (organisationIds.length) {
      await database.brand.deleteMany({
        where: { organisationId: { in: organisationIds } },
      });
      await database.outboxEvent.deleteMany({
        where: { organisationId: { in: organisationIds } },
      });
      await database.auditEvent.deleteMany({
        where: { organisationId: { in: organisationIds } },
      });
      await database.membership.deleteMany({
        where: { organisationId: { in: organisationIds } },
      });
      await database.organisation.deleteMany({
        where: { id: { in: organisationIds } },
      });
    }
    if (userIds.length) {
      await database.session.deleteMany({ where: { userId: { in: userIds } } });
      await database.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await app.close();
  });

  it('creates secure sessions and rejects cross-tenant organisation access', async () => {
    const firstAgent = request.agent(app.getHttpServer());
    const secondAgent = request.agent(app.getHttpServer());

    const firstRegistration = await firstAgent.post('/api/auth/register').send({
      email: firstEmail,
      displayName: 'Owner A',
      password: 'correct horse battery staple',
    });
    expect(firstRegistration.status).toBe(201);
    expect(firstRegistration.headers['set-cookie']?.[0]).toContain(
      'campaignproof_session=',
    );
    userIds.push(firstRegistration.body.user.id as string);

    const secondRegistration = await secondAgent
      .post('/api/auth/register')
      .send({
        email: secondEmail,
        displayName: 'Owner B',
        password: 'another correct secure passphrase',
      });
    expect(secondRegistration.status).toBe(201);
    userIds.push(secondRegistration.body.user.id as string);

    const creation = await firstAgent.post('/api/organisations').send({
      name: `Tenant Isolation ${nonce}`,
      timezone: 'Asia/Almaty',
    });
    expect(creation.status).toBe(201);
    const organisationId = creation.body.organisation.id as string;
    organisationIds.push(organisationId);

    const secondOrganisation = await secondAgent
      .post('/api/organisations')
      .send({ name: `Tenant B ${nonce}`, timezone: 'UTC' });
    organisationIds.push(secondOrganisation.body.organisation.id as string);

    const brand = await firstAgent
      .post(`/api/organisations/${organisationId}/brands`)
      .send({ name: 'Tenant A Brand' });
    expect(brand.status).toBe(201);

    const ownerAccess = await firstAgent.get(
      `/api/organisations/${organisationId}`,
    );
    expect(ownerAccess.status).toBe(200);
    expect(ownerAccess.body.organisation.role).toBe('OWNER');

    const crossTenantAccess = await secondAgent.get(
      `/api/organisations/${organisationId}`,
    );
    expect(crossTenantAccess.status).toBe(403);
    expect(crossTenantAccess.body.error.code).toBe(
      'ORGANISATION_ACCESS_DENIED',
    );
    expect(
      (await secondAgent.get(`/api/organisations/${organisationId}/brands`))
        .status,
    ).toBe(403);
    expect(
      (
        await secondAgent
          .post(`/api/organisations/${organisationId}/campaigns`)
          .send({
            brandId: brand.body.brand.id,
            name: 'Cross-tenant campaign',
            currency: 'KZT',
            requirements: [],
          })
      ).status,
    ).toBe(403);
    expect(
      (
        await secondAgent.get(
          `/api/organisations/${organisationId}/finance-summary`,
        )
      ).status,
    ).toBe(403);

    const audit = await database.auditEvent.findFirst({
      where: { organisationId, action: 'organisation.created' },
    });
    expect(audit?.actorUserId).toBe(firstRegistration.body.user.id);
  }, 20_000);
});
