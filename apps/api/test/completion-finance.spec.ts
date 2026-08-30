import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  AssignmentStatus,
  DeliverableStatus,
  MembershipRole,
  ReviewDecision,
  ReviewStage,
} from '@campaignproof/database';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/http/api-exception.filter';
import { requestIdMiddleware } from '../src/common/http/request-id.middleware';
import { DatabaseService } from '../src/database/database.service';

describe('publication, metrics and finance completion', () => {
  let app: INestApplication;
  let database: DatabaseService;
  let organisationId = '';
  let ownerUserId = '';
  let creatorUserId = '';
  let outsiderUserId = '';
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
      await database.metricSnapshot.deleteMany({ where: { organisationId } });
      await database.publicationProof.deleteMany({ where: { organisationId } });
      await database.ledgerEntry.deleteMany({ where: { organisationId } });
      await database.reviewApproval.deleteMany({ where: { organisationId } });
      await database.deliverableVersion.deleteMany({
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
    const userIds = [ownerUserId, creatorUserId, outsiderUserId].filter(
      Boolean,
    );
    await database.session.deleteMany({ where: { userId: { in: userIds } } });
    await database.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('moves approved work through proof, metrics, payment-ready and an idempotent payment', async () => {
    const owner = request.agent(app.getHttpServer());
    const creatorAgent = request.agent(app.getHttpServer());
    const outsider = request.agent(app.getHttpServer());

    const ownerRegistration = await owner.post('/api/auth/register').send({
      email: `finance-owner-${nonce}@example.test`,
      displayName: 'Finance Owner',
      password: 'finance owner secure passphrase',
    });
    ownerUserId = ownerRegistration.body.user.id as string;
    const creatorRegistration = await creatorAgent
      .post('/api/auth/register')
      .send({
        email: `reporting-creator-${nonce}@example.test`,
        displayName: 'Reporting Creator',
        password: 'reporting creator secure passphrase',
      });
    creatorUserId = creatorRegistration.body.user.id as string;
    const outsiderRegistration = await outsider
      .post('/api/auth/register')
      .send({
        email: `finance-outsider-${nonce}@example.test`,
        displayName: 'Finance Outsider',
        password: 'finance outsider secure passphrase',
      });
    outsiderUserId = outsiderRegistration.body.user.id as string;

    const organisation = await owner.post('/api/organisations').send({
      name: `Completion Org ${nonce}`,
      timezone: 'Asia/Almaty',
    });
    organisationId = organisation.body.organisation.id as string;
    const brand = await owner
      .post(`/api/organisations/${organisationId}/brands`)
      .send({ name: 'Completion Brand' });
    const creator = await database.creator.create({
      data: {
        organisationId,
        userId: creatorUserId,
        email: `reporting-creator-${nonce}@example.test`,
        displayName: 'Reporting Creator',
      },
    });
    const campaign = await owner
      .post(`/api/organisations/${organisationId}/campaigns`)
      .send({
        brandId: brand.body.brand.id,
        name: 'Completion Campaign',
        currency: 'KZT',
        brandReviewNeeded: false,
        requirements: [],
      });
    const assignmentResponse = await owner
      .post(`/api/campaigns/${campaign.body.campaign.id}/assignments`)
      .send({
        creatorId: creator.id,
        feeMinor: '18000000',
        currency: 'KZT',
        deliverables: [{ title: 'Published reel', format: 'VIDEO' }],
      });
    const assignmentId = assignmentResponse.body.assignment.id as string;
    const deliverableId = assignmentResponse.body.assignment.deliverables[0]
      .id as string;
    await database.assignment.update({
      where: { id: assignmentId },
      data: { status: AssignmentStatus.ACCEPTED },
    });
    const version = await database.deliverableVersion.create({
      data: {
        organisationId,
        deliverableId,
        versionNumber: 1,
        submittedById: creatorUserId,
      },
    });
    await database.reviewApproval.create({
      data: {
        organisationId,
        versionId: version.id,
        stage: ReviewStage.AGENCY,
        decision: ReviewDecision.APPROVED,
        decidedByUserId: ownerUserId,
      },
    });
    await database.deliverable.update({
      where: { id: deliverableId },
      data: { status: DeliverableStatus.AGENCY_APPROVED },
    });

    expect(
      (
        await outsider.get(
          `/api/organisations/${organisationId}/finance-summary`,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await owner
          .post(`/api/deliverables/${deliverableId}/publication-proof`)
          .send({
            platform: 'Instagram',
            publicUrl: 'https://example.test/posts/wrong-user',
            publishedAt: new Date().toISOString(),
            disclosureConfirmed: true,
          })
      ).status,
    ).toBe(403);

    const proofResponse = await creatorAgent
      .post(`/api/deliverables/${deliverableId}/publication-proof`)
      .send({
        platform: 'Instagram',
        publicUrl: 'https://example.test/posts/completion',
        publishedAt: new Date().toISOString(),
        disclosureConfirmed: true,
        evidenceUrl: 'https://example.test/evidence/completion',
      });
    expect(proofResponse.status).toBe(201);
    expect(proofResponse.body.publicationProof.approvedVersionId).toBe(
      version.id,
    );
    const proofId = proofResponse.body.publicationProof.id as string;

    const metricsResponse = await creatorAgent
      .post(`/api/publication-proofs/${proofId}/metrics`)
      .send({
        checkpoint: '24_HOURS',
        capturedAt: new Date().toISOString(),
        views: 1000,
        reach: 800,
        likes: 80,
        comments: 10,
        shares: 5,
        saves: 5,
      });
    expect(metricsResponse.status).toBe(201);
    expect(metricsResponse.body.metric.engagementCount).toBe('100');
    expect(metricsResponse.body.metric.engagementRateBps).toBe(1250);
    expect(
      (await database.assignment.findUnique({ where: { id: assignmentId } }))
        ?.status,
    ).toBe(AssignmentStatus.PAYMENT_READY);

    const completion = await creatorAgent.get(
      `/api/assignments/${assignmentId}/completion`,
    );
    expect(completion.status).toBe(200);
    expect(
      completion.body.assignment.deliverables[0].publicationProof.metrics[0]
        .checkpoint,
    ).toBe('24_HOURS');

    const summary = await owner.get(
      `/api/organisations/${organisationId}/finance-summary`,
    );
    expect(summary.status).toBe(200);
    expect(summary.body.assignments[0]).toMatchObject({
      grossFeeMinor: '18000000',
      balanceMinor: '18000000',
      paymentReady: true,
    });

    const paymentBody = {
      amountMinor: '18000000',
      currency: 'KZT',
      paidAt: new Date().toISOString(),
      reference: 'BANK-42',
    };
    const firstPayment = await owner
      .post(`/api/assignments/${assignmentId}/mark-paid`)
      .set('Idempotency-Key', `payment-${nonce}`)
      .send(paymentBody);
    const repeatedPayment = await owner
      .post(`/api/assignments/${assignmentId}/mark-paid`)
      .set('Idempotency-Key', `payment-${nonce}`)
      .send(paymentBody);
    expect(firstPayment.status).toBe(201);
    expect(repeatedPayment.status).toBe(201);
    expect(repeatedPayment.body.payment.id).toBe(firstPayment.body.payment.id);
    expect(
      await database.ledgerEntry.count({
        where: { assignmentId, type: 'PAYMENT' },
      }),
    ).toBe(1);
    expect(
      (await database.assignment.findUnique({ where: { id: assignmentId } }))
        ?.status,
    ).toBe(AssignmentStatus.PAID);
    expect(
      await database.auditEvent.count({
        where: {
          organisationId,
          action: {
            in: [
              'publication_proof.created',
              'metric_snapshot.created',
              'assignment.payment_recorded',
            ],
          },
        },
      }),
    ).toBe(3);
  });
});
